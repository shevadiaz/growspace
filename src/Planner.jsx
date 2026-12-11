import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { apiRequest } from './api.js';
import GreenhousePreview from './GreenhousePreview.jsx';
import { calculatePlan, CROPS, DEFAULT_INPUTS, formatMoney, formatNumber, geometry, isBedValid } from './planner.js';
import { createWorkbook } from './xlsx.js';

function readDraft() {
  try {
    const saved = JSON.parse(localStorage.getItem('growspace-v3') || 'null');
    if (saved?.input) return {
      inputs: { ...DEFAULT_INPUTS, ...saved.input },
      beds: Array.isArray(saved.beds) ? saved.beds : [],
      id: saved.id || '',
      name: saved.name || '',
    };
  } catch {
    // Ignore a malformed local draft and start a clean plan.
  }
  return { inputs: { ...DEFAULT_INPUTS }, beds: [], id: '', name: '' };
}

function LayoutSvg({ inputs, beds, selected, onSelect, onMove, onFinish }) {
  const [drag, setDrag] = useState(null);
  const { ghLength, ghWidth } = inputs;
  const x = 85;
  const y = 42;
  const width = 330;
  const height = 475;
  const tx = (value) => (ghWidth > 0 ? (value / ghWidth) * width : 0);
  const ty = (value) => (ghLength > 0 ? (value / ghLength) * height : 0);
  const hydroWidth = Math.max(0, Math.min(ghWidth, Number(inputs.hydroWidth) || 0));
  const hydroRows = hydroWidth > 0 ? Math.min(8, Math.max(1, Math.floor(hydroWidth / 0.45))) : 0;
  const hydroRowWidth = hydroRows ? Math.min(0.2, hydroWidth / (hydroRows + 1)) : 0;
  const hydroPlantMarkers = Math.min(18, Math.max(2, Math.floor(ghLength / 1.2)));

  function startDrag(event, index) {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    onSelect(index);
    setDrag({ index, clientX: event.clientX, clientY: event.clientY, bed: { ...beds[index] } });
  }

  function moveDrag(event) {
    if (!drag || !(ghLength > 0 && ghWidth > 0)) return;
    const next = {
      ...drag.bed,
      x: Math.round((drag.bed.x + ((event.clientX - drag.clientX) / width) * ghWidth) * 10) / 10,
      y: Math.round((drag.bed.y + ((event.clientY - drag.clientY) / height) * ghLength) * 10) / 10,
    };
    onMove(drag.index, next);
  }

  if (!(ghLength > 0 && ghWidth > 0)) {
    return <svg viewBox="0 0 500 570" role="img" aria-label="Blank greenhouse layout"><rect width="500" height="570" rx="14" fill="#fbfcff" /><rect x="55" y="90" width="390" height="360" rx="14" stroke="#d6d9e8" strokeWidth="2" strokeDasharray="8 8" fill="#f7f5fb" /><text x="250" y="250" textAnchor="middle" fontSize="20" fontWeight="700" fill="#586382">Your blank greenhouse canvas</text><text x="250" y="281" textAnchor="middle" fontSize="13" fill="#8291a7">Enter length and width to get started</text></svg>;
  }

  return (
    <svg viewBox="0 0 500 570" role="img" aria-label="Schematic top-view greenhouse layout" onPointerMove={moveDrag} onPointerUp={() => { setDrag(null); onFinish(); }} onPointerCancel={() => { setDrag(null); onFinish(); }}>
      <rect width="500" height="570" fill="#fbfcff" />
      <text x="250" y="24" textAnchor="middle" fontSize="11" fill="#52617c" fontWeight="700">{formatNumber(ghWidth)} m wide</text>
      <text x="24" y="280" textAnchor="middle" fontSize="11" fill="#52617c" fontWeight="700" transform="rotate(-90 24 280)">{formatNumber(ghLength)} m long</text>
      <rect x={x} y={y} width={width} height={height} rx="5" fill="#fff" stroke="#77859b" strokeWidth="2" />
      <rect x={x} y={y} width={tx(hydroWidth)} height={height} fill="#eaf3f8" />
      {Array.from({ length: hydroRows }, (_, row) => {
        const rowX = x + tx((row + 1) * hydroWidth / (hydroRows + 1));
        const rowY = y + 24;
        const rowHeight = Math.max(0, height - 48);
        const markerCount = Math.max(2, Math.floor(hydroPlantMarkers * rowHeight / height));
        return (
          <g key={`hydro-row-${row}`} aria-hidden="true">
            <rect x={rowX - tx(hydroRowWidth) / 2} y={rowY} width={tx(hydroRowWidth)} height={rowHeight} rx="3" fill="#9fc6d7" stroke="#6f9db3" strokeWidth="1" />
            {Array.from({ length: markerCount }, (_, marker) => (
              <circle key={`hydro-plant-${marker}`} cx={rowX} cy={rowY + rowHeight * (marker + 0.5) / markerCount} r="2.3" fill="#4f965f" />
            ))}
          </g>
        );
      })}
      {hydroWidth > 0 && <text x={x + tx(hydroWidth) / 2} y={y + 15} textAnchor="middle" fontSize="8" fontWeight="800" letterSpacing=".6" fill="#52778b" pointerEvents="none">HYDROPONIC</text>}
      <rect x={x + tx(hydroWidth)} y={y} width={tx(inputs.walkwayWidth)} height={height} fill="#faeadc" />
      <rect x={x + tx(hydroWidth + inputs.walkwayWidth)} y={y} width={Math.max(0, tx(ghWidth - hydroWidth - inputs.walkwayWidth))} height={height} fill="#f2eefb" />
      {Array.from({ length: 10 }, (_, index) => <line key={`grid-${index}`} x1={x + tx(hydroWidth + inputs.walkwayWidth)} y1={y + (height * index) / 10} x2={x + width} y2={y + (height * index) / 10} stroke="#dfd6f1" strokeWidth=".6" />)}
      {beds.map((bed, index) => {
        const active = selected === index;
        const bx = x + tx(bed.x);
        const by = y + ty(bed.y);
        const bw = tx(bed.w);
        const bh = ty(bed.l);
        return <g key={`bed-${index}`} data-bed={index} role="button" aria-label={`Raised bed ${index + 1}`} tabIndex={0} style={{ cursor: 'grab', touchAction: 'none' }} onPointerDown={(event) => startDrag(event, index)} onClick={() => onSelect(index)}><rect x={bx} y={by} width={bw} height={bh} rx="4" fill={active ? '#df9b86' : '#bdb2e0'} stroke={active ? '#b4533e' : '#897cb5'} strokeWidth={active ? 3 : 1.5} />{bw > 24 && bh > 27 && <text x={bx + bw / 2} y={by + bh / 2 + 4} textAnchor="middle" fontSize="11" fontWeight="800" fill={active ? '#552c25' : '#3d3765'} pointerEvents="none">B{index + 1}</text>}</g>;
      })}
      <rect x={x} y={y} width={width} height={height} rx="5" fill="none" stroke="#77859b" strokeWidth="2" pointerEvents="none" />
      {geometry(inputs).width > 0.35 && <text x={x + tx(geometry(inputs).x0 + geometry(inputs).width / 2)} y={y + height + 21} textAnchor="middle" fontSize="11" fill="#52617c" fontWeight="700">BEDS</text>}
    </svg>
  );
}

function reportRows(plan, result) {
  return [
    ['Greenhouse dimensions', `${plan.ghLength} × ${plan.ghWidth} m`],
    ['Total greenhouse area', `${formatNumber(plan.ghLength * plan.ghWidth)} m²`],
    ['Existing hydroponic width', `${plan.hydroWidth} m`],
    ['Walkway width', `${plan.walkwayWidth} m`],
    ['Available planting strip', `${formatNumber(result.stripArea)} m²`],
    ['Crop', CROPS[plan.cropSelect]?.name || plan.cropSelect],
    ['Example planting spacing', `${result.spacing * 100} cm`],
    ['Raised beds', String(result.count)],
    ['Growing media', `${formatNumber(result.liters, 0)} L`],
    ['Estimated plant capacity', String(result.plants)],
    ['Estimated material cost', formatMoney(result.total)],
    ['Budget', formatMoney(plan.budget)],
  ];
}

export default function PlannerPage() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const [draft, setDraft] = useState(readDraft);
  const [catalog, setCatalog] = useState(null);
  const [basis, setBasis] = useState('average');
  const [selected, setSelected] = useState(-1);
  const [mode, setMode] = useState('3d');
  const [toast, setToast] = useState({ message: '', error: false });
  const [busy, setBusy] = useState(false);
  const { inputs, beds, id, name } = draft;
  const result = useMemo(() => calculatePlan(inputs, beds, catalog, basis), [inputs, beds, catalog, basis]);
  const usable = inputs.ghLength > 0 && inputs.ghWidth > 0 && inputs.bedLength > 0 && inputs.bedWidth > 0 && inputs.bedDepth > 0;
  const error = result.error;
  const frameQuote = result.frameQuote;
  const mediaQuote = result.mediaQuote;

  useEffect(() => {
    apiRequest('/api/prices').then((response) => setCatalog(response.catalog)).catch((requestError) => {
      setToast({ message: `Cannot load price catalog: ${requestError.message}`, error: true });
    });
  }, []);

  useEffect(() => {
    const crop = params.get('crop');
    const edit = params.get('edit');
    if (crop && CROPS[crop]) {
      setDraft((current) => ({ ...current, inputs: { ...current.inputs, cropSelect: crop } }));
    }
    if (edit) {
      apiRequest('/api/plans').then(({ plans }) => {
        const plan = plans.find((item) => item.id === edit);
        if (plan) setDraft({ inputs: { ...DEFAULT_INPUTS, ...plan.inputs }, beds: plan.beds, id: plan.id, name: plan.name });
        else setToast({ message: 'Saved plan not found.', error: true });
      }).catch((requestError) => setToast({ message: `Could not load plan: ${requestError.message}`, error: true }));
    }
  // Query parameters are read once when the planner page opens.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    localStorage.setItem('growspace-v3', JSON.stringify({ input: inputs, beds, id, name }));
  }, [inputs, beds, id, name]);

  function updateInput(key, value) {
    const nextValue = ['cropSelect', 'frameType', 'mediaType'].includes(key) ? value : (value === '' ? '' : Number(value));
    setDraft((current) => ({ ...current, inputs: { ...current.inputs, [key]: nextValue } }));
  }

  function toastMessage(message, isError = false) {
    setToast({ message, error: isError });
  }

  function addBed() {
    if (!(inputs.ghLength > 0 && inputs.ghWidth > 0 && inputs.bedLength > 0 && inputs.bedWidth > 0 && inputs.bedDepth > 0)) {
      toastMessage('Complete greenhouse length/width and bed length/width/depth first.', true);
      return;
    }
    const { x0, width } = geometry(inputs);
    if (width <= 0) return toastMessage('Hydroponics and walkway leave no raised-bed area.', true);
    if (inputs.bedWidth > width) return toastMessage(`Bed width (${formatNumber(inputs.bedWidth, 2)} m) exceeds the available strip (${formatNumber(width, 2)} m).`, true);
    if (inputs.bedLength > inputs.ghLength) return toastMessage('Bed length exceeds greenhouse length.', true);
    const bed = { x: x0, y: 0, w: inputs.bedWidth, l: inputs.bedLength };
    if (isBedValid(bed, inputs, beds)) {
      setDraft((current) => ({ ...current, beds: [...current.beds, bed] }));
      setSelected(beds.length);
      return toastMessage('Bed added — drag to position it.');
    }
    const maxX = inputs.ghWidth - inputs.bedWidth;
    const maxY = inputs.ghLength - inputs.bedLength;
    for (let yi = 0; yi <= Math.ceil(maxY * 10); yi += 1) {
      for (let xi = 0; xi <= Math.ceil((maxX - x0) * 10); xi += 1) {
        const candidate = { ...bed, x: Number(Math.min(maxX, x0 + xi / 10).toFixed(4)), y: Number(Math.min(maxY, yi / 10).toFixed(4)) };
        if (isBedValid(candidate, inputs, beds)) {
          setDraft((current) => ({ ...current, beds: [...current.beds, candidate] }));
          setSelected(beds.length);
          return toastMessage('Bed added — drag to position it.');
        }
      }
    }
    toastMessage('No valid bed placement found. Try Auto arrange or reduce the bed gap.', true);
  }

  function autoArrange() {
    const { x0, width } = geometry(inputs);
    const { bedWidth, bedLength, bedGap, ghLength } = inputs;
    if (!(usable && width > 0 && bedWidth <= width && bedLength <= ghLength)) {
      toastMessage('Enter valid greenhouse and raised bed dimensions first.', true);
      return;
    }
    const columns = Math.min(20, Math.floor((width + bedGap + 1e-6) / (bedWidth + bedGap)));
    const rows = Math.min(80, Math.floor((ghLength + bedGap + 1e-6) / (bedLength + bedGap)));
    const arranged = [];
    for (let column = 0; column < columns; column += 1) {
      for (let row = 0; row < rows; row += 1) {
        arranged.push({
          x: Number((x0 + column * (bedWidth + bedGap)).toFixed(3)),
          y: Number((row * (bedLength + bedGap)).toFixed(3)),
          w: bedWidth,
          l: bedLength,
        });
      }
    }
    setDraft((current) => ({ ...current, beds: arranged }));
    setSelected(-1);
    toastMessage('Raised beds arranged automatically. You can drag them to customize.');
  }

  function moveBed(index, nextBed) {
    setDraft((current) => {
      const others = current.beds.filter((_, otherIndex) => otherIndex !== index);
      if (!isBedValid(nextBed, current.inputs, others)) return current;
      return { ...current, beds: current.beds.map((bed, bedIndex) => bedIndex === index ? nextBed : bed) };
    });
  }

  function resetPlan() {
    setDraft({ inputs: { ...DEFAULT_INPUTS }, beds: [], id: '', name: '' });
    setSelected(-1);
    toastMessage('Plan cleared. Enter new measurements to start.');
  }

  async function savePlan() {
    if (error) return toastMessage(error, true);
    setBusy(true);
    try {
      const response = await apiRequest('/api/plans', {
        method: 'POST',
        body: JSON.stringify({ id: id || undefined, name: name.trim() || 'Untitled project', inputs, beds }),
      });
      setDraft((current) => ({ ...current, id: response.plan.id, name: response.plan.name }));
      toastMessage('Saved! Your plan is now available in My Plans.');
    } catch (requestError) {
      toastMessage(`Could not save: ${requestError.message}`, true);
    } finally {
      setBusy(false);
    }
  }

  function exportData() {
    return { inputs, beds, result, name: name.trim() || 'Untitled project', date: new Date().toLocaleDateString('en-GB') };
  }

  async function exportPdf() {
    if (error) return toastMessage(error, true);
    try {
      const [{ jsPDF }, { default: autoTable }] = await Promise.all([
        import('jspdf'),
        import('jspdf-autotable'),
      ]);
      const data = exportData();
      const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
      pdf.setFillColor(31, 45, 70);
      pdf.rect(0, 0, 210, 47, 'F');
      pdf.setTextColor(255, 255, 255);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(23);
      pdf.text('GrowSpace', 15, 20);
      pdf.setFontSize(10);
      pdf.text('GREENHOUSE PLANNING REPORT', 15, 30);
      pdf.setFontSize(9);
      pdf.text(`${data.name} | ${data.date}`, 15, 38);
      pdf.setTextColor(35, 49, 73);
      pdf.setFontSize(14);
      pdf.text('Planning inputs and estimates', 15, 61);
      autoTable(pdf, { startY: 68, head: [['Measure', 'Estimate']], body: reportRows(data.inputs, data.result), headStyles: { fillColor: [45, 60, 88] }, styles: { fontSize: 9 } });
      const scheduleStart = pdf.lastAutoTable.finalY + 12;
      pdf.setFontSize(13);
      pdf.text('Bed-by-bed schedule', 15, scheduleStart);
      autoTable(pdf, { startY: scheduleStart + 6, head: [['Bed', 'X (m)', 'Y (m)', 'L (m)', 'W (m)', 'Media (L)', 'Plants']], body: data.result.bedRows.map((bed) => [bed.no, formatNumber(bed.x, 2), formatNumber(bed.y, 2), formatNumber(bed.l, 2), formatNumber(bed.w, 2), formatNumber(bed.volume, 0), bed.capacity]), headStyles: { fillColor: [45, 60, 88] }, styles: { fontSize: 8 } });
      pdf.save(`GrowSpace-${safeFilename(data.name)}.pdf`);
      toastMessage('Your PDF report has been generated.');
    } catch (requestError) {
      toastMessage(`PDF export failed: ${requestError.message}`, true);
    }
  }

  async function exportExcel() {
    if (error) return toastMessage(error, true);
    try {
      const data = exportData();
      const workbook = createWorkbook([
        {
          name: 'Project Summary',
          rows: [
            ['GROWSPACE / PROJECT REPORT', ''],
            ['Project', data.name],
            ['Generated', data.date],
            [],
            ...reportRows(data.inputs, data.result),
            [],
            ['COST COMPONENTS', 'Estimated cost (Rp)'],
            ['Frames', data.result.frames],
            ['Media', data.result.media],
            ['Additional materials', data.result.extra],
            ['Total', data.result.total],
          ],
        },
        {
          name: 'Bed Schedule',
          rows: [
            ['Bed', 'X (m)', 'Y (m)', 'Length (m)', 'Width (m)', 'Media (L)', 'Plant capacity'],
            ...data.result.bedRows.map((bed) => [bed.no, bed.x, bed.y, bed.l, bed.w, bed.volume, bed.capacity]),
          ],
        },
      ]);
      downloadBlob(workbook, `GrowSpace-${safeFilename(data.name)}.xlsx`);
      toastMessage('Your Excel report has been generated.');
    } catch (requestError) {
      toastMessage(`Excel export failed: ${requestError.message}`, true);
    }
  }

  return (
    <section className="page active" aria-labelledby="plannerHeading">
      <div className="page-eyebrow">SPACE DESIGN</div>
      <div className="page-heading"><div><h1 id="plannerHeading">Layout Planner<span className="heading-dot">.</span></h1><p>Start with a blank greenhouse, add or auto-arrange raised beds, then review live calculations and save your plan.</p></div><div className="planner-actions-top"><button className="outline-small" type="button" onClick={resetPlan}><i className="bi bi-plus-circle" /> New plan</button><button className="outline-small" type="button" onClick={resetPlan}><i className="bi bi-arrow-counterclockwise" /> Clear plan</button></div></div>
      {toast.message && <div className={`studio-toast visible ${toast.error ? 'error' : 'good'}`} role="status">{toast.message}</div>}
      <div className="notice"><i className="bi bi-info-circle" /><div><strong>Planning concept, not a construction drawing.</strong> Existing hydroponic dimensions and circulation clearances are estimates until confirmed by on-site measurements.</div></div>
      <div className="planner-grid">
        <div className="surface-card form-card">
          <div className="card-head"><div><h3>Space configuration</h3><p>Measurements in meters (m).</p></div></div>
          <label>Project name<input type="text" maxLength="80" placeholder="e.g. Trial raised beds" value={name} onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))} /></label>
          <div className="field-title">GREENHOUSE</div>
          <div className="input-pair">{[['ghLength', 'Length (m)', 'e.g. 20', 100], ['ghWidth', 'Width (m)', 'e.g. 5', 50]].map(([key, label, placeholder, max]) => <label key={key}>{label}<input type="number" min="0" max={max} step="0.1" placeholder={placeholder} value={inputs[key] || ''} onChange={(event) => updateInput(key, event.target.value)} /></label>)}</div>
          <div className="field-title">SPACE ALLOCATION</div>
          <label>Existing hydroponic width (m)<input type="number" min="0" max="50" step="0.1" placeholder="e.g. 2.5" value={inputs.hydroWidth || ''} onChange={(event) => updateInput('hydroWidth', event.target.value)} /></label>
          <p className="small text-muted mb-3">Enter its width to show the existing hydroponic channels in the preview.</p>
          <label>Access walkway width (m)<input type="number" min="0" max="50" step="0.1" placeholder="e.g. 1" value={inputs.walkwayWidth || ''} onChange={(event) => updateInput('walkwayWidth', event.target.value)} /></label>
          <p className="small text-muted mb-3">Available bed-strip width = greenhouse width − hydroponic width − walkway width.</p>
          <div className="field-title">PROPOSED RAISED BEDS</div>
          <div className="input-pair">{[['bedLength', 'Bed length (m)', 'e.g. 3'], ['bedWidth', 'Bed width (m)', 'e.g. 1.2']].map(([key, label, placeholder]) => <label key={key}>{label}<input type="number" min="0" step="0.1" placeholder={placeholder} value={inputs[key] || ''} onChange={(event) => updateInput(key, event.target.value)} /></label>)}</div>
          <div className="input-pair">{[['bedDepth', 'Bed depth (m)', 'e.g. 0.3'], ['bedGap', 'Gap between beds (m)', '0.5']].map(([key, label, placeholder]) => <label key={key}>{label}<input type="number" min="0" step="0.05" placeholder={placeholder} value={inputs[key] ?? ''} onChange={(event) => updateInput(key, event.target.value)} /></label>)}</div>
          <label>Planting edge margin (m)<input type="number" min="0" step="0.01" value={inputs.edgeMargin ?? 0.1} onChange={(event) => updateInput('edgeMargin', event.target.value)} /></label>
          <label>Selected crop<select value={inputs.cropSelect} onChange={(event) => updateInput('cropSelect', event.target.value)}>{Object.entries(CROPS).map(([key, crop]) => <option key={key} value={key}>{crop.name}</option>)}</select></label>
          <div className="form-hint"><i className="bi bi-check-circle" /> Measurements update calculations automatically. Use 3D Preview or switch to 2D Edit Layout to drag bed positions.</div>
        </div>
        <div className="surface-card visualization-card">
          <div className="card-head"><div><h3>Greenhouse floor plan</h3><p>Switch between editable 2D layout and interactive 3D crop preview</p></div><span className="soft-chip">2D + 3D</span></div>
          <div className="studio-toolbar"><button className="tool-chip" type="button" onClick={addBed}><i className="bi bi-plus-lg" /> Add bed</button><button className="tool-chip" type="button" onClick={autoArrange}><i className="bi bi-magic" /> Auto arrange</button><button className="tool-chip danger" type="button" onClick={() => { if (selected < 0) return toastMessage('Select a bed first.', true); setDraft((current) => ({ ...current, beds: current.beds.filter((_, index) => index !== selected) })); setSelected(-1); toastMessage('Selected bed removed.'); }}><i className="bi bi-trash" /> Remove selected</button></div>
          <div className="preview-mode-tabs" role="group" aria-label="Planner view mode"><button type="button" className={`preview-tab ${mode === '3d' ? 'active' : ''}`} aria-pressed={mode === '3d'} onClick={() => setMode('3d')}><i className="bi bi-box" /> 3D Preview</button><button type="button" className={`preview-tab ${mode === '2d' ? 'active' : ''}`} aria-pressed={mode === '2d'} onClick={() => setMode('2d')}><i className="bi bi-grid-3x3" /> 2D Edit Layout</button></div>
          {mode === '3d' ? <GreenhousePreview inputs={inputs} beds={beds} /> : <div className="layout-canvas studio-canvas"><LayoutSvg inputs={inputs} beds={beds} selected={selected} onSelect={setSelected} onMove={moveBed} onFinish={() => {}} /></div>}
          <div className="layout-legend"><span><i className="legend-key hydro-key" />Existing hydroponics</span><span><i className="legend-key path-key" />Walkway</span><span><i className="legend-key bed-key" />Raised beds</span></div>
          <div className="selection-status">{selected >= 0 ? `Selected: Raised bed ${selected + 1} — drag to reposition, or remove it.` : beds.length ? 'Select any bed, then drag to move.' : 'No raised beds yet. Add your first bed to start designing.'}</div>
          <p className="canvas-caption">{!usable ? 'Enter greenhouse and bed measurements, then click Add bed.' : beds.length ? (error || 'Click a bed, then drag it. Positions snap to 10 cm. Layout is illustrative, not a construction drawing.') : 'Your canvas is empty. Click Add bed or Auto arrange when ready.'}</p>
        </div>
      </div>
      <div className="section-head inline-section-title"><div><h2>Live planning summary</h2><p>Your results appear after you add raised beds.</p></div></div>
      <div className="results-row">{[['Usable bed strip', usable ? `${formatNumber(result.stripArea)} m²` : '—'], ['Planned beds', usable ? `${result.count} beds` : '—'], ['Total growing media', usable ? `${formatNumber(result.liters, 0)} L` : '—'], ['Estimated plant capacity', usable ? `${formatNumber(result.plants, 0)} plants` : '—']].map(([label, value]) => <div className="result-item" key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
      <div className="section-head inline-section-title"><div><div className="page-eyebrow">LIVE CALCULATIONS</div><h2>Costs & calculation breakdown</h2><p>Everything updates based on the beds you place above.</p></div></div>
      <div className="calc-grid">
        <div className="surface-card"><div className="card-head"><div><h3>Raised bed cost estimator</h3><p>Automatically based on recorded supplier quotations.</p></div></div>
          <div className="price-callout"><i className="bi bi-tags" /><div><strong>Research-based material price catalog</strong><p>Prices are included in the <Link to="/prices">Material Price Catalog</Link>. Select material types below; prices are indicative, not live.</p></div></div>
          <label>Frame material<select value={inputs.frameType} onChange={(event) => updateInput('frameType', event.target.value)}>{catalog?.frames?.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label>Growing media<select value={inputs.mediaType} onChange={(event) => updateInput('mediaType', event.target.value)}>{catalog?.media?.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label>Price estimate to use<select value={basis} onChange={(event) => setBasis(event.target.value)}><option value="average">Average reference price</option><option value="low">Low reference price</option><option value="high">High reference price</option></select></label>
          <div className="formula-note">{catalog ? `Source-based estimates (checked ${catalog.as_of}): ${frameQuote?.product.name || 'frame'} (${result.frameUnits} units) + ${mediaQuote?.product.name || 'media'} (${result.mediaUnits} bags). Excludes labor, supports, transport and taxes.` : 'Loading supplier prices…'}</div>
          <div className="price-mini-stats">{['low', 'average', 'high'].map((priceBasis) => <div key={priceBasis}><span>{priceBasis[0].toUpperCase() + priceBasis.slice(1)} estimate</span><strong>{catalog ? formatMoney(calculatePlan(inputs, beds, catalog, priceBasis).total) : '—'}</strong></div>)}</div>
          <label>Additional materials per bed (Rp)<input type="number" min="0" step="1000" value={inputs.extraCost || 0} onChange={(event) => updateInput('extraCost', event.target.value)} /></label>
          <label>Available project budget (Rp)<input type="number" min="0" step="10000" placeholder="Your budget" value={inputs.budget || ''} onChange={(event) => updateInput('budget', event.target.value)} /></label>
          <div className="formula-note">Prices are researched from cited online references, not AI or live market feeds. Confirm actual supplier quotes before purchasing.</div>
        </div>
        <div className="surface-card calc-result"><div className="card-head"><div><h3>Estimated project cost</h3><p>Based on the active layout.</p></div><i className="bi bi-receipt" /></div><div className="big-cost">{beds.length ? formatMoney(result.total) : '—'}</div><div className="cost-row"><span>Frames / construction</span><strong>{beds.length ? formatMoney(result.frames) : '—'}</strong></div><div className="cost-row"><span>Growing media</span><strong>{beds.length ? formatMoney(result.media) : '—'}</strong></div><div className="cost-row"><span>Additional materials</span><strong>{beds.length ? formatMoney(result.extra) : '—'}</strong></div><div className="cost-row total"><span>Estimated total</span><strong>{beds.length ? formatMoney(result.total) : '—'}</strong></div><div className="budget-info">{!beds.length ? 'Add a bed to see your estimate.' : inputs.budget > 0 ? (result.total <= inputs.budget ? `Within budget · ${formatMoney(inputs.budget - result.total)} remaining.` : `Over budget by ${formatMoney(result.total - inputs.budget)}.`) : 'Enter your project budget to compare costs.'}</div><div className="formula-note">GrowSpace calculates volume = length × width × depth and cost = quantity × unit price. Estimates exclude labor, transport, and material wastage.</div></div>
      </div>
      <div className="section-head"><div><h2>Calculation breakdown</h2><p>So every value can be verified manually.</p></div></div>
      <div className="formula-grid">{[['01 / MEDIA VOLUME', 'Length × Width × Depth × 1,000', beds.length ? `${beds.length} beds total → ${formatNumber(result.liters, 0)} L. Each bed: length × width × depth × 1,000.` : 'Waiting for a valid raised bed.'], ['02 / PLANT CAPACITY', 'Rows × Columns × Bed Count', beds.length ? `${beds.length} beds → ${result.plants} planting positions. Spacing assumption: ${result.spacing * 100} cm, with ${inputs.edgeMargin} m edge margin.` : 'Add a raised bed to calculate crop capacity.'], ['03 / SPACE ALLOCATION', 'Total − Occupied − Walkway', usable ? `${formatNumber(inputs.ghLength * inputs.ghWidth)} − ${formatNumber(inputs.hydroWidth * inputs.ghLength)} − ${formatNumber(inputs.walkwayWidth * inputs.ghLength)} = ${formatNumber(result.stripArea)} m² potential strip.` : 'Enter greenhouse dimensions to calculate usable space.']].map(([title, formula, text]) => <div className="formula-card" key={title}><span>{title}</span><strong>{formula}</strong><p>{text}</p></div>)}</div>
      <div className="planner-bottom"><div className="notice small"><i className={`bi ${error ? 'bi-exclamation-triangle' : 'bi-check-circle'}`} /><div>{error || 'Valid schematic layout. Confirm actual on-site clearances before construction.'}</div></div><div className="studio-bottom-actions"><button className="primary-action" type="button" onClick={savePlan} disabled={busy}><i className="bi bi-cloud-arrow-up" />{busy ? 'Saving…' : 'Save to My Plans'}</button><button className="outline-small" type="button" onClick={exportPdf}><i className="bi bi-file-earmark-pdf" /> PDF Report</button><button className="outline-small" type="button" onClick={exportExcel}><i className="bi bi-file-earmark-spreadsheet" /> Excel Report</button></div></div>
    </section>
  );
}

function safeFilename(name) {
  return (name || 'GrowSpace-Plan').replace(/[^a-z0-9_-]+/gi, '-').slice(0, 60);
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
