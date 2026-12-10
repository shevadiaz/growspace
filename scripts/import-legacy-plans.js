import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const required = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'];
for (const key of required) {
  if (!process.env[key]) throw new Error(`Missing required environment variable: ${key}`);
}

const legacyPath = path.join(process.cwd(), 'data', 'legacy-plans.json');
const source = await readFile(legacyPath, 'utf8');
const plans = JSON.parse(source);
if (!Array.isArray(plans)) throw new Error('Legacy plans file must contain a JSON array.');

if (plans.length === 0) {
  console.log('No legacy plans to import.');
  process.exit(0);
}

const rows = plans.map((plan) => ({
  id: String(plan.id),
  name: String(plan.name).slice(0, 80),
  inputs: plan.inputs,
  beds: plan.beds,
  created_at: plan.createdAt || new Date().toISOString(),
  updated_at: plan.updatedAt || plan.createdAt || new Date().toISOString(),
}));
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const { error } = await supabase.from('plans').upsert(rows, { onConflict: 'id' });
if (error) throw new Error(`Could not import legacy plans: ${error.message}`);
console.log(`Imported ${rows.length} legacy plan(s) into Supabase.`);
