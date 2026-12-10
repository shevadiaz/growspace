import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createClient } from '@supabase/supabase-js';
import { rateLimit } from 'express-rate-limit';
import { validatePlan } from './validation.js';
const require = createRequire(import.meta.url);
const catalog = require('../data/material-catalog.json');

const required = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'ADMIN_USERNAME', 'ADMIN_PASSWORD_HASH', 'SESSION_SECRET'];
for (const key of required) {
  if (!process.env[key]) throw new Error(`Missing required environment variable: ${key}`);
}
if (process.env.SESSION_SECRET.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters.');

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const app = express();
const cookieName = 'growspace_session';
const isProduction = process.env.NODE_ENV === 'production';
app.disable('x-powered-by');
app.use(express.json({ limit: '50kb' }));
app.use(cookieParser());
app.use('/api/auth/login', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
}));

function sessionFromRequest(req) {
  const token = req.cookies[cookieName];
  if (!token) return null;
  try {
    return jwt.verify(token, process.env.SESSION_SECRET);
  } catch {
    return null;
  }
}

function requireAdmin(req, res, next) {
  const session = sessionFromRequest(req);
  if (!session || session.sub !== process.env.ADMIN_USERNAME) {
    return res.status(401).json({ error: 'Admin login required' });
  }
  req.adminSession = session;
  return next();
}

function requireCsrf(req, res, next) {
  if (!req.adminSession?.csrf || req.get('x-csrf-token') !== req.adminSession.csrf) {
    return res.status(403).json({ error: 'Invalid session token. Reload the page.' });
  }
  return next();
}

app.get('/api/health', async (_req, res) => {
  const { error } = await supabase.from('plans').select('id').limit(1);
  if (error) return res.status(503).json({ status: 'unavailable', error: 'Database is not ready' });
  return res.json({ status: 'ok' });
});

app.post('/api/auth/login', async (req, res) => {
  const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const valid = username === process.env.ADMIN_USERNAME
    && await bcrypt.compare(password, process.env.ADMIN_PASSWORD_HASH);
  if (!valid) return res.status(401).json({ error: 'Incorrect username or password.' });

  const csrf = randomBytes(24).toString('hex');
  const token = jwt.sign({ sub: username, csrf }, process.env.SESSION_SECRET, { expiresIn: '12h' });
  res.cookie(cookieName, token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'strict',
    maxAge: 12 * 60 * 60 * 1000,
    path: '/',
  });
  return res.json({ authenticated: true, csrfToken: csrf });
});

app.get('/api/auth/session', (req, res) => {
  const session = sessionFromRequest(req);
  if (!session || session.sub !== process.env.ADMIN_USERNAME) {
    return res.json({ authenticated: false });
  }
  return res.json({ authenticated: true, csrfToken: session.csrf });
});

app.post('/api/auth/logout', requireAdmin, requireCsrf, (_req, res) => {
  res.clearCookie(cookieName, { httpOnly: true, secure: isProduction, sameSite: 'strict', path: '/' });
  return res.json({ authenticated: false });
});

app.get('/api/prices', requireAdmin, (_req, res) => res.json({ catalog }));

app.get('/api/plans', requireAdmin, async (_req, res) => {
  const { data, error } = await supabase.from('plans')
    .select('id,name,inputs,beds,created_at,updated_at')
    .order('updated_at', { ascending: false });
  if (error) return res.status(500).json({ error: 'Could not load saved plans' });
  return res.json({ plans: data.map(toPlan) });
});

app.post('/api/plans', requireAdmin, requireCsrf, async (req, res) => {
  const validated = validatePlan(req.body);
  if (validated.error) return res.status(422).json({ error: validated.error });
  const plan = validated.value;
  const now = new Date().toISOString();
  const existingId = typeof plan.id === 'string' ? plan.id : '';
  let result;
  if (existingId) {
    const { data: existing, error: lookupError } = await supabase.from('plans')
      .select('id,created_at').eq('id', existingId).maybeSingle();
    if (lookupError) return res.status(500).json({ error: 'Could not update saved plan' });
    if (existing) {
      result = await supabase.from('plans').update({
        name: plan.name,
        inputs: plan.inputs,
        beds: plan.beds,
        updated_at: now,
      }).eq('id', existingId).select('id,name,inputs,beds,created_at,updated_at').single();
    }
  }
  if (!result) {
    const { count, error: countError } = await supabase.from('plans').select('id', { count: 'exact', head: true });
    if (countError) return res.status(500).json({ error: 'Could not check saved plan limit' });
    if (count >= 100) return res.status(422).json({ error: '100 plan limit reached' });
    const id = existingId || randomBytes(8).toString('hex');
    result = await supabase.from('plans').insert({
      id, name: plan.name, inputs: plan.inputs, beds: plan.beds, created_at: now, updated_at: now,
    }).select('id,name,inputs,beds,created_at,updated_at').single();
  }
  if (result.error) return res.status(500).json({ error: 'Could not save plan' });
  return res.json({ ok: true, plan: toPlan(result.data) });
});

app.delete('/api/plans/:id', requireAdmin, requireCsrf, async (req, res) => {
  const { data, error } = await supabase.from('plans').delete().eq('id', req.params.id).select('id').maybeSingle();
  if (error) return res.status(500).json({ error: 'Could not delete saved plan' });
  if (!data) return res.status(404).json({ error: 'Plan not found' });
  return res.json({ ok: true });
});

function toPlan(row) {
  return {
    id: row.id,
    name: row.name,
    inputs: row.inputs,
    beds: row.beds,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const root = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(root, '../public');
app.use(express.static(publicDir, { index: false }));
app.use((req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  return res.sendFile(path.join(publicDir, 'index.html'), (error) => {
    if (error) next(error);
  });
});

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: 'Internal server error' });
});

if (!process.env.VERCEL) {
  const port = Number(process.env.PORT || 3000);
  app.listen(port, () => console.log(`GrowSpace server listening on port ${port}`));
}

export default app;
