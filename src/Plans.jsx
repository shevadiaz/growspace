import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import catalog from '../data/material-catalog.json';
import { apiRequest } from './api.js';
import { calculatePlan, DEFAULT_INPUTS, formatMoney, formatNumber } from './planner.js';
import { generatePlanningPdf } from './pdfReport.js';
import { createWorkbook } from './xlsx.js';

function SavedLayout({ inputs, beds }) {
  const x = 85;
  const y = 42;
  const width = 330;
  const height = 475;
  const tx = (value) => value / inputs.ghWidth * width;
  const ty = (value) => value / inputs.ghLength * height;
  const hydroWidth = Math.max(0, Math.min(inputs.ghWidth, Number(inputs.hydroWidth) || 0));
  const walkwayWidth = Math.max(0, Math.min(inputs.ghWidth - hydroWidth, Number(inputs.walkwayWidth) || 0));
  const hydroRows = hydroWidth > 0 ? Math.min(8, Math.max(1, Math.floor(hydroWidth / 0.4))) : 0;

  return (
    <svg viewBox="0 0 500 570" role="img" aria-label="Saved greenhouse layout">
      <rect width="500" height="570" fill="#fbfcff" />
      <text x="250" y="24" textAnchor="middle" fontSize="11" fill="#52617c" fontWeight="700">{formatNumber(inputs.ghWidth)} m wide</text>
      <text x="24" y="280" textAnchor="middle" fontSize="11" fill="#52617c" fontWeight="700" transform="rotate(-90 24 280)">{formatNumber(inputs.ghLength)} m long</text>
      <rect x={x} y={y} width={width} height={height} fill="#f2eefb" stroke="#77859b" strokeWidth="2" />
      <rect x={x} y={y} width={tx(hydroWidth)} height={height} fill="#eaf3f8" />
      <rect x={x + tx(hydroWidth)} y={y} width={tx(walkwayWidth)} height={height} fill="#faeadc" />
      {Array.from({ length: hydroRows }, (_, index) => {
        const channelX = x + tx((index + 1) * hydroWidth / (hydroRows + 1));
        return <line key={`hydro-${index}`} x1={channelX} y1={y + 12} x2={channelX} y2={y + height - 12} stroke="#9fc6d7" strokeWidth="4" strokeLinecap="round" />;
      })}
      {Array.from({ length: 10 }, (_, index) => <line key={`grid-${index}`} x1={x + tx(hydroWidth + walkwayWidth)} y1={y + (height * index) / 10} x2={x + width} y2={y + (height * index) / 10} stroke="#dfd6f1" strokeWidth=".6" />)}
      {beds.map((bed, index) => {
        const bedX = x + tx(bed.x);
        const bedY = y + ty(bed.y);
        const bedW = tx(bed.w);
        const bedH = ty(bed.l);
        return <g key={`bed-${index}`}><rect x={bedX} y={bedY} width={bedW} height={bedH} rx="4" fill="#bdb2e0" stroke="#897cb5" /><text x={bedX + bedW / 2} y={bedY + bedH / 2 + 4} textAnchor="middle" fill="#3d3765" fontSize="11" fontWeight="700">B{index + 1}</text></g>;
      })}
      <rect x={x} y={y} width={width} height={height} fill="none" stroke="#77859b" strokeWidth="2" />
      {hydroWidth > 0.1 && <text x={x + tx(hydroWidth / 2)} y={y + height + 21} textAnchor="middle" fontSize="11" fill="#52617c" fontWeight="700">HYDRO</text>}
      {walkwayWidth > 0.1 && <text x={x + tx(hydroWidth + walkwayWidth / 2)} y={y + height + 21} textAnchor="middle" fontSize="11" fill="#52617c" fontWeight="700">PATH</text>}
      {inputs.ghWidth - hydroWidth - walkwayWidth > 0.35 && <text x={x + tx(hydroWidth + walkwayWidth + (inputs.ghWidth - hydroWidth - walkwayWidth) / 2)} y={y + height + 21} textAnchor="middle" fontSize="11" fill="#52617c" fontWeight="700">BEDS</text>}
    </svg>
  );
}

export default function PlansPage() {
  const [plans, setPlans] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const selected = plans.find((plan) => plan.id === selectedId) || null;
  const result = useMemo(() => selected
    ? calculatePlan({ ...DEFAULT_INPUTS, ...selected.inputs }, selected.beds, catalog)
    : null, [selected]);

  async function loadPlans() {
    setError('');
    try {
      const response = await apiRequest('/api/plans');
      setPlans(response.plans);
      setSelectedId((current) => response.plans.some((plan) => plan.id === current)
        ? current : response.plans[0]?.id || '');
    } catch (requestError) {
      setError(`Could not load saved plans: ${requestError.message}`);
    }
  }

  useEffect(() => {
    loadPlans();
  }, []);

  async function deletePlan() {
    if (!selected || !window.confirm(`Delete "${selected.name}" permanently?`)) return;
    try {
      await apiRequest(`/api/plans/${encodeURIComponent(selected.id)}`, { method: 'DELETE' });
      setPlans((current) => current.filter((plan) => plan.id !== selected.id));
      setSelectedId('');
    } catch (requestError) {
      setError(`Could not delete: ${requestError.message}`);
    }
  }

  async function exportPdf() {
    if (!selected || !result) return;
    try {
      await generatePlanningPdf({
        name: selected.name,
        date: new Date().toLocaleDateString('en-GB'),
        inputs: { ...DEFAULT_INPUTS, ...selected.inputs },
        beds: selected.beds,
        result,
      });
    } catch (requestError) {
      setError(`PDF export failed: ${requestError.message}`);
    }
  }

  async function exportExcel() {
    if (!selected || !result) return;
    try {
      const workbook = createWorkbook([
        {
          name: 'Project Summary',
          rows: [
            ['Project', selected.name],
            ['Greenhouse dimensions', `${selected.inputs.ghLength} × ${selected.inputs.ghWidth} m`],
            ['Crop', selected.inputs.cropSelect],
            ['Raised beds', result.count],
            ['Growing media (L)', result.liters],
            ['Plant capacity', result.plants],
            ['Estimated total (Rp)', result.total],
          ],
        },
        {
          name: 'Bed Schedule',
          rows: [
            ['Bed', 'X (m)', 'Y (m)', 'Length (m)', 'Width (m)', 'Media (L)', 'Plant capacity'],
            ...result.bedRows.map((bed) => [bed.no, bed.x, bed.y, bed.l, bed.w, bed.volume, bed.capacity]),
          ],
        },
      ]);
      const url = URL.createObjectURL(workbook);
      const link = document.createElement('a');
      link.href = url;
      link.download = `GrowSpace-${safeFilename(selected.name)}.xlsx`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (requestError) {
      setError(`Excel export failed: ${requestError.message}`);
    }
  }

  return (
    <section className="page active">
      <div className="page-eyebrow">YOUR DESIGN LIBRARY</div>
      <div className="page-heading"><div><h1>My Plans<span className="heading-dot">.</span></h1><p>Your greenhouse designs, saved on the server and available from this website.</p></div><Link to="/planner" className="primary-action text-decoration-none"><i className="bi bi-plus-lg" /> Create plan</Link></div>
      <div className="notice"><i className="bi bi-shield-exclamation" /><div>Prototype workspace: saved plans are shared by users of this installation. Avoid personal or sensitive information.</div></div>
      {error && <div className="studio-toast visible error" role="alert">{error}</div>}
      <div className="plans-layout">
        <div className="surface-card"><div className="card-head"><div><h3>Saved projects</h3><p>Choose a plan to preview, edit, export, or delete.</p></div><span className="soft-chip">{plans.length} PLANS</span></div>
          <div className="plan-list">{plans.length ? plans.map((plan) => <button key={plan.id} className={`saved-plan-item ${selectedId === plan.id ? 'chosen' : ''}`} type="button" onClick={() => setSelectedId(plan.id)}><span className="saved-icon"><i className="bi bi-grid-3x3-gap" /></span><span className="saved-copy"><strong>{plan.name}</strong><small>Updated {new Date(plan.updatedAt).toLocaleDateString('en-GB')}</small></span><i className="bi bi-chevron-right" /></button>) : <div className="empty-plans"><i className="bi bi-inboxes" /><p>{error ? 'Plans could not be loaded.' : 'No saved plans yet. Start by creating and saving a layout.'}</p>{!error && <Link to="/planner">Create first plan</Link>}</div>}</div>
        </div>
        <div className="surface-card detail-card">
          {!selected || !result ? <div className="detail-empty"><i className="bi bi-folder2-open" /><h3>Select a saved plan</h3><p>Its layout, calculations, and report actions will appear here.</p></div> : <>
            <div className="detail-head"><span className="detail-tag">SAVED PROJECT</span><h2>{selected.name}</h2><p>Last saved: {new Date(selected.updatedAt).toLocaleString('en-GB')}</p></div>
            <div className="detail-kpis">{[['Beds', result.count], ['Media', `${formatNumber(result.liters, 0)} L`], ['Plants', result.plants], ['Cost', formatMoney(result.total)]].map(([label, value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
            <div className="detail-layout"><SavedLayout inputs={{ ...DEFAULT_INPUTS, ...selected.inputs }} beds={selected.beds} /></div>
            <div className="saved-breakdown"><h3>Cost breakdown</h3>{[['Frames / construction', result.frames], ['Growing media', result.media], ['Additional materials', result.extra], ['Estimated total', result.total]].map(([label, amount]) => <div className="saved-breakrow" key={label}><span>{label}</span><strong>{formatMoney(amount)}</strong></div>)}</div>
            <div className="saved-schedule"><h3>Bed schedule</h3><div className="schedule-scroller"><table className="table table-sm"><thead><tr><th>Bed</th><th>Length</th><th>Width</th><th>Media</th><th>Plants</th></tr></thead><tbody>{result.bedRows.map((bed) => <tr key={bed.no}><td>{bed.no}</td><td>{formatNumber(bed.l, 2)} m</td><td>{formatNumber(bed.w, 2)} m</td><td>{formatNumber(bed.volume, 0)} L</td><td>{bed.capacity}</td></tr>)}</tbody></table></div></div>
            <div className="saved-actions"><button className="primary-action" type="button" onClick={() => navigate(`/planner?edit=${encodeURIComponent(selected.id)}`)}><i className="bi bi-pencil-square" /> Edit</button><button className="outline-small" type="button" onClick={exportPdf}><i className="bi bi-file-earmark-pdf" /> PDF</button><button className="outline-small" type="button" onClick={exportExcel}><i className="bi bi-file-earmark-spreadsheet" /> Excel</button><button className="outline-small delete-action" type="button" onClick={deletePlan}><i className="bi bi-trash" /> Delete</button></div>
          </>}
        </div>
      </div>
    </section>
  );
}

function safeFilename(name) {
  return (name || 'GrowSpace-Plan').replace(/[^a-z0-9_-]+/gi, '-').slice(0, 60);
}
