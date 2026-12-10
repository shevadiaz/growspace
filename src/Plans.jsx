import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import catalog from '../data/material-catalog.json';
import { apiRequest } from './api.js';
import { calculatePlan, DEFAULT_INPUTS, formatMoney, formatNumber } from './planner.js';
import { createWorkbook } from './xlsx.js';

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
      const [{ jsPDF }, { default: autoTable }] = await Promise.all([
        import('jspdf'),
        import('jspdf-autotable'),
      ]);
      const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
      pdf.setFillColor(31, 45, 70);
      pdf.rect(0, 0, 210, 35, 'F');
      pdf.setTextColor(255, 255, 255);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(20);
      pdf.text('GrowSpace / Saved Plan', 15, 20);
      pdf.setFontSize(10);
      pdf.text(`${selected.name} | ${new Date(selected.updatedAt).toLocaleDateString('en-GB')}`, 15, 29);
      autoTable(pdf, {
        startY: 45,
        head: [['Measure', 'Estimate']],
        body: [
          ['Greenhouse', `${selected.inputs.ghLength} × ${selected.inputs.ghWidth} m`],
          ['Crop', selected.inputs.cropSelect],
          ['Raised beds', String(result.count)],
          ['Growing media', `${formatNumber(result.liters, 0)} L`],
          ['Plant capacity', String(result.plants)],
          ['Estimated total', formatMoney(result.total)],
        ],
        headStyles: { fillColor: [45, 60, 88] },
      });
      autoTable(pdf, {
        startY: pdf.lastAutoTable.finalY + 10,
        head: [['Bed', 'X (m)', 'Y (m)', 'Length (m)', 'Width (m)', 'Media (L)', 'Plants']],
        body: result.bedRows.map((bed) => [bed.no, bed.x, bed.y, bed.l, bed.w, Math.round(bed.volume), bed.capacity]),
        headStyles: { fillColor: [45, 60, 88] },
        styles: { fontSize: 8 },
      });
      pdf.save(`GrowSpace-${safeFilename(selected.name)}.pdf`);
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
            <div className="detail-layout"><svg viewBox="0 0 500 570" role="img" aria-label="Saved greenhouse layout"><rect width="500" height="570" fill="#fbfcff" /><rect x="85" y="42" width="330" height="475" fill="#f2eefb" stroke="#77859b" strokeWidth="2" />{selected.beds.map((bed, index) => <g key={index}><rect x={85 + bed.x / selected.inputs.ghWidth * 330} y={42 + bed.y / selected.inputs.ghLength * 475} width={bed.w / selected.inputs.ghWidth * 330} height={bed.l / selected.inputs.ghLength * 475} rx="4" fill="#bdb2e0" stroke="#897cb5" /><text x={85 + (bed.x + bed.w / 2) / selected.inputs.ghWidth * 330} y={42 + (bed.y + bed.l / 2) / selected.inputs.ghLength * 475} textAnchor="middle" fill="#3d3765">B{index + 1}</text></g>)}</svg></div>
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
