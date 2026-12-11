import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import catalog from '../data/material-catalog.json';
import logoUrl from '../assets/growspace-logo.png';
import { apiRequest, setCsrfFromResponse, setCsrfToken } from './api.js';
const PlannerPage = lazy(() => import('./Planner.jsx'));
const PlansPage = lazy(() => import('./Plans.jsx'));

const pageItems = [
  ['/', 'Dashboard', 'bi-house-door'],
  ['/planner', 'Layout Planner', 'bi-bounding-box'],
  ['/plans', 'My Plans', 'bi-folder2-open'],
  ['/plants', 'Plant Library', 'bi-journals'],
  ['/prices', 'Price Catalog', 'bi-tags'],
];

const pageTitles = {
  '/': 'Dashboard',
  '/planner': 'Layout Planner',
  '/plans': 'My Plans',
  '/plants': 'Plant Library',
  '/prices': 'Price Catalog',
  '/about': 'About GrowSpace',
};

function LoginPage({ onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const result = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      setCsrfFromResponse(result);
      onLogin();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <form className="login-card" onSubmit={submit}>
        <img className="logo" src={logoUrl} alt="GrowSpace Planning Studio" />
        <h1 className="h4 text-center mb-2">Admin Login</h1>
        <p className="text-center text-secondary mb-4">Sign in to access the planning workspace.</p>
        {error && <div className="alert alert-danger" role="alert">{error}</div>}
        <label className="form-label" htmlFor="username">Username</label>
        <input className="form-control mb-3" id="username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required />
        <label className="form-label" htmlFor="password">Password</label>
        <input className="form-control mb-4" id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        <button className="btn btn-login w-100" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </main>
  );
}

function SiteLayout({ onLogout, children }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const title = pageTitles[location.pathname] || 'GrowSpace';
  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? 'open' : ''}`} aria-label="Primary navigation">
        <Link className="brand" to="/" onClick={() => setMenuOpen(false)}>
          <img src={logoUrl} alt="GrowSpace Planning Studio" className="brand-image" />
        </Link>
        <div className="workspace-tag"><span className="workspace-icon"><i className="bi bi-building" /></span><span><strong>President University</strong><small>Greenhouse project</small></span></div>
        <div className="nav-label">WORKSPACE</div>
        <nav className="main-nav" aria-label="Workspace pages">
          {pageItems.map(([to, label, icon]) => (
            <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={() => setMenuOpen(false)}>
              <i className={`bi ${icon}`} /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="nav-label info-label">INFORMATION</div>
        <nav className="main-nav">
          <NavLink to="/about" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={() => setMenuOpen(false)}>
            <i className="bi bi-info-circle" /><span>About GrowSpace</span>
          </NavLink>
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-tip"><i className="bi bi-stars" /><strong>Start with a plan.</strong><span>Make every square meter count before you build.</span><Link to="/planner" className="tip-action">Create a layout <i className="bi bi-arrow-up-right" /></Link></div>
          <div className="sidebar-footer">VERSION 8.0 · PLANNING STUDIO</div>
        </div>
      </aside>
      <button type="button" className={`sidebar-backdrop ${menuOpen ? 'show' : ''}`} aria-label="Close navigation" onClick={() => setMenuOpen(false)} />
      <div className="content-shell">
        <header className="topbar">
          <button type="button" className="mobile-menu" aria-label="Open navigation" onClick={() => setMenuOpen(true)}><i className="bi bi-list" /></button>
          <div className="breadcrumb-label"><span>WORKSPACE</span><i className="bi bi-chevron-right" /><strong>{title}</strong></div>
          <div className="topbar-right"><span className="prototype-pill"><span className="live-dot" /> Prototype</span><button type="button" className="btn btn-sm btn-outline-secondary" onClick={onLogout}>Logout</button></div>
        </header>
        <main className="main-content">{children}</main>
        <footer className="footer"><span>© GrowSpace · President University greenhouse planning concept</span><span>Designed to plan before you plant.</span></footer>
      </div>
    </div>
  );
}

function DashboardPage() {
  const activeTiltCard = useRef(null);

  function clearDashboardTilt() {
    const card = activeTiltCard.current;
    if (!card) return;
    ['--tilt-x', '--tilt-y', '--pointer-x', '--pointer-y'].forEach((property) => {
      card.style.removeProperty(property);
    });
    activeTiltCard.current = null;
  }

  function updateDashboardTilt(event) {
    if (event.pointerType === 'touch' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      clearDashboardTilt();
      return;
    }

    const card = event.target instanceof Element
      ? event.target.closest('.stat-card, .journey-card, .quick-card, .dashboard-saved-banner')
      : null;
    if (!card || !event.currentTarget.contains(card)) {
      clearDashboardTilt();
      return;
    }

    if (activeTiltCard.current && activeTiltCard.current !== card) clearDashboardTilt();
    activeTiltCard.current = card;

    const bounds = card.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width));
    const y = Math.min(1, Math.max(0, (event.clientY - bounds.top) / bounds.height));
    card.style.setProperty('--tilt-x', `${((0.5 - y) * 7).toFixed(2)}deg`);
    card.style.setProperty('--tilt-y', `${((x - 0.5) * 7).toFixed(2)}deg`);
    card.style.setProperty('--pointer-x', `${(x * 100).toFixed(1)}%`);
    card.style.setProperty('--pointer-y', `${(y * 100).toFixed(1)}%`);
  }

  return (
    <section
      className="page active"
      aria-labelledby="dashboardHeading"
      onPointerMove={updateDashboardTilt}
      onPointerLeave={clearDashboardTilt}
      onPointerCancel={clearDashboardTilt}
    >
      <div className="page-eyebrow">YOUR GREENHOUSE, BETTER PLANNED</div>
      <div className="hero">
        <div className="hero-content">
          <div className="hero-kicker"><i className="bi bi-stars" /> THE SMARTER WAY TO PLAN</div>
          <h1 id="dashboardHeading">Make space for<br /><em>what grows next.</em></h1>
          <p>Plan your greenhouse layout, calculate materials, and visualize planting possibilities — all in one place.</p>
          <Link className="btn-hero" to="/planner">Start planning <i className="bi bi-arrow-right" /></Link>
        </div>
        <div aria-hidden="true" className="hero-art"><div className="art-circle art-circle-lg" /><div className="art-circle art-circle-sm" /><div className="art-board"><div className="board-top"><span /><span /><span /></div><div className="board-inner"><div className="board-hydro" /><div className="board-path" /><div className="board-beds"><i /><i /><i /><i /></div></div></div><div className="art-float"><i className="bi bi-bounding-box" /><span>SPACE OPTIMIZED</span></div></div>
      </div>
      <div className="dashboard-saved-banner"><div><i className="bi bi-folder2-open" /><strong>Saved plans</strong><span>View previously saved layouts and reopen them for editing.</span></div><Link to="/plans">Open My Plans <i className="bi bi-arrow-right" /></Link></div>
      <div className="section-head"><div><h2>Greenhouse overview</h2><p>Illustrative baseline based on an estimated 5 × 20 m greenhouse.</p></div><Link className="text-action" to="/planner">Edit dimensions <i className="bi bi-arrow-up-right" /></Link></div>
      <div className="stats-grid">
        {[['Total floor area', '100', 'm²', 'Estimated greenhouse footprint', 'bi-aspect-ratio'], ['Potential bed area', '30', 'm²', 'Available strip before clearances', 'bi-grid'], ['Planned raised beds', '5', 'beds', 'Calculated from current dimensions', 'bi-layers'], ['Estimated capacity', '0', 'plants', 'Based on spacing assumptions', 'bi-flower1']].map(([label, amount, unit, note, icon]) => (
          <article className="stat-card" key={label}><div className="stat-top"><span>{label}</span><i className={`bi ${icon}`} /></div><div className="stat-number">{amount}<small>{unit}</small></div><div className="stat-bottom">{note}</div></article>
        ))}
      </div>
      <div className="two-cols">
        <section className="surface-card journey-card"><div className="card-head"><div><h3>What can you do here?</h3><p>Three tools for better decisions.</p></div></div>
          {[['Plan your space', 'Map hydroponics, pathways, and proposed beds.', 'bi-bounding-box', 'lavender', '/planner'], ['Calculate with clarity', 'See media volume, plant counts, and costs.', 'bi-calculator', 'peach', '/planner'], ['Explore plant options', 'Use editable spacing assumptions for planning.', 'bi-journals', 'blue', '/plants']].map(([name, desc, icon, color, to]) => <div className="feature-row" key={name}><div className={`feature-icon ${color}`}><i className={`bi ${icon}`} /></div><div><strong>{name}</strong><small>{desc}</small></div><Link aria-label={name} to={to}><i className="bi bi-arrow-up-right" /></Link></div>)}
        </section>
        <section className="surface-card quick-card"><div className="card-head"><div><h3>Planning snapshot</h3><p>Current model, not an on-site survey.</p></div><span className="soft-chip">LIVE MODEL</span></div><div aria-hidden="true" className="mini-layout"><div className="mini-zone hydro">HYDROPONIC</div><div className="mini-zone walkway">WALKWAY</div><div className="mini-zone beds">RAISED BEDS</div></div><div className="legend-row"><span><i className="legend-key hydro-key" />Existing hydroponics</span><span><i className="legend-key path-key" />Access</span><span><i className="legend-key bed-key" />Proposed beds</span></div><Link className="outline-action" to="/planner">Explore full layout <i className="bi bi-arrow-right" /></Link></section>
      </div>
    </section>
  );
}

function PlantLibraryPage() {
  const plants = [
    ['🥬', 'p-lettuce', 'LEAFY GREEN', 'Lettuce', 'A potential raised-bed crop requiring attention to temperature and spacing.', '25 × 25 cm', 'lettuce'],
    ['🌿', 'p-kangkung', 'WARM-SEASON GREEN', 'Kangkung', 'A candidate for warm conditions; cultivation setup still needs validation.', '20 × 20 cm', 'kangkung'],
    ['🥬', 'p-pakcoy', 'LEAFY GREEN', 'Pakcoy', 'Consider pest protection given earlier greenhouse pest issues.', '25 × 25 cm', 'pakcoy'],
    ['🌱', 'p-spinach', 'LEAFY GREEN', 'Bayam', 'Another crop option to consider when planning trial plots.', '20 × 20 cm', 'spinach'],
  ];
  return <section className="page active"><div className="page-eyebrow">REFERENCE MATERIAL</div><div className="page-heading"><div><h1>Plant Library<span className="heading-dot">.</span></h1><p>Example spacing inputs to help you start planning.</p></div></div><div className="notice"><i className="bi bi-exclamation-circle" /><div><strong>Validate before real planting.</strong> These spacings are illustrative starting values, not approved recommendations for a specific cultivar. Verify them using reliable cultivation guidelines and measurements before implementation.</div></div><div className="plant-grid">{plants.map(([emoji, color, type, name, description, spacing, crop]) => <article className="plant-card" key={crop}><div className={`plant-illustration ${color}`}>{emoji}</div><span className="plant-type">{type}</span><h3>{name}</h3><p>{description}</p><div className="plant-meta"><span>Example grid spacing</span><strong>{spacing}</strong></div><Link className="outline-action" to={`/planner?crop=${crop}`}>Use in planner <i className="bi bi-arrow-right" /></Link></article>)}</div></section>;
}

function AboutPage() {
  return <section className="page active"><div className="page-eyebrow">OUR PURPOSE</div><div className="about-hero"><div className="about-label">ABOUT THE PROJECT</div><h1>Good planning is<br /><em>where growth begins.</em></h1><p>GrowSpace is a web-based planning tool developed as a student innovation concept to support greenhouse space development at President University.</p></div><div className="two-cols about-cols"><article className="surface-card"><div className="card-head"><div><h3>Why we created GrowSpace</h3></div><i className="bi bi-lightbulb" /></div><p>Our project explores how some existing paved space could be planned for raised beds while keeping the hydroponic installations and access paths. Before any construction, they need to estimate available space, growing media, plant capacity, and costs.</p><p>GrowSpace brings these planning tasks into one simple, visual tool. Instead of relying only on separate manual calculations and sketches, users can explore options and review the numbers in one place.</p></article><article className="surface-card"><div className="card-head"><div><h3>Our mission</h3></div><i className="bi bi-bullseye" /></div><p>To make greenhouse planting-area planning easier to understand, quicker to complete, and more accurate through transparent calculations and clear layout visualization.</p><div className="mission-tags"><span>Accessible</span><span>Practical</span><span>Transparent</span></div></article></div><div className="surface-card about-process"><div className="card-head"><div><h3>How it works</h3><p>Four steps from idea to an actionable planning estimate.</p></div></div><div className="process-grid">{[['01', 'Enter dimensions', 'Set greenhouse and raised-bed measurements.'], ['02', 'Allocate space', 'Account for hydroponics and walkways.'], ['03', 'Calculate', 'Estimate media, plant capacity, and cost.'], ['04', 'Review & validate', 'Cross-check the plan before construction.']].map(([n, title, copy]) => <div key={n}><span>{n}</span><strong>{title}</strong><p>{copy}</p></div>)}</div></div><div className="about-footnote"><i className="bi bi-shield-check" /><span>GrowSpace is a student prototype. It does not measure actual greenhouse conditions, predict crop yield, or replace on-site engineering and agronomic validation.</span></div></section>;
}

function PriceCatalogPage() {
  const money = (value) => `Rp ${Math.round(value).toLocaleString('id-ID')}`;
  return <section className="page active"><div className="page-eyebrow">RESEARCH-BASED CATALOG · NO AI</div><div className="page-heading"><div><h1>Material Price Catalog<span className="heading-dot">.</span></h1><p>Browse material prices already researched for GrowSpace. No supplier data entry is required.</p></div></div><div className="notice"><i className="bi bi-info-circle" /><div><strong>Indicative, not live prices — checked {catalog.as_of}.</strong> Online sources may change. Confirm volume, quality, stock, shipping to Cikarang, labor and VAT before purchase. Prices do not mean the materials are structurally suitable.</div></div>{[['frames', 'Frame construction'], ['media', 'Growing media']].map(([key, title]) => <section key={key}><div className="section-head" style={{ marginTop: 28 }}><div><div className="page-eyebrow">REFERENCE MATERIALS</div><h2>{title}</h2></div></div><div className="price-columns">{catalog[key].map((item) => {const prices = item.quotes.map((quote) => quote.price);const average = prices.reduce((sum, price) => sum + price, 0) / prices.length;return <article className="surface-card price-panel" key={item.id}><div className="card-head"><div><h3>{item.name}</h3><p>Unit: {item.unit}</p></div></div><div className="price-mini-stats"><div><span>Low</span><strong>{money(Math.min(...prices))}</strong></div><div><span>Average</span><strong>{money(average)}</strong></div><div><span>High</span><strong>{money(Math.max(...prices))}</strong></div></div><p>{item.description}</p><div className="formula-note"><strong>Reference listings</strong></div>{item.quotes.map((quote) => <div className="reference-quote" key={quote.source}><strong>{quote.source}</strong><div>{money(quote.price)} / {item.unit} · {quote.listed}</div><a href={quote.url} target="_blank" rel="noreferrer">View source ↗</a></div>)}</article>;})}</div></section>)}<div className="surface-card price-panel"><h3>How GrowSpace calculates ranges</h3><p><strong>Low</strong> = minimum reference unit price × rounded-up material quantity. <strong>Average</strong> = arithmetic mean unit price × quantity. <strong>High</strong> = maximum reference unit price × quantity. Costs exclude transport, installation, structural supports and taxes.</p><Link className="primary-action" to="/planner">Open Layout Planner →</Link></div></section>;
}

function RequireAdmin({ authenticated, children }) {
  return authenticated ? children : <Navigate to="/login" replace />;
}

export default function App() {
  const [auth, setAuth] = useState('loading');
  const navigate = useNavigate();

  async function refreshSession() {
    const result = await apiRequest('/api/auth/session');
    setCsrfFromResponse(result);
    setAuth(result.authenticated ? 'ready' : 'signed-out');
    return result.authenticated;
  }

  useEffect(() => {
    let active = true;
    apiRequest('/api/auth/session').then((result) => {
      if (!active) return;
      setCsrfFromResponse(result);
      setAuth(result.authenticated ? 'ready' : 'signed-out');
    }).catch(() => {
      if (active) setAuth('error');
    });
    return () => { active = false; };
  }, []);

  async function logout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } finally {
      setCsrfToken('');
      setAuth('signed-out');
      navigate('/login');
    }
  }

  if (auth === 'loading') return <div className="app-loading">Loading GrowSpace…</div>;
  if (auth === 'error') return <div className="app-loading">Could not connect to GrowSpace API. Check server configuration and try again.</div>;
  return (
    <Routes>
      <Route path="/login" element={auth === 'ready' ? <Navigate to="/" replace /> : <LoginPage onLogin={refreshSession} />} />
      <Route path="*" element={<RequireAdmin authenticated={auth === 'ready'}><SiteLayout onLogout={logout}><Suspense fallback={<div className="app-loading">Loading page…</div>}><Routes><Route path="/" element={<DashboardPage />} /><Route path="/planner" element={<PlannerPage />} /><Route path="/plans" element={<PlansPage />} /><Route path="/plants" element={<PlantLibraryPage />} /><Route path="/prices" element={<PriceCatalogPage />} /><Route path="/about" element={<AboutPage />} /><Route path="*" element={<Navigate to="/" replace />} /></Routes></Suspense></SiteLayout></RequireAdmin>} />
    </Routes>
  );
}
