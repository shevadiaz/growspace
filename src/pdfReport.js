import { CROPS, formatMoney, formatNumber } from './planner.js';

const COLORS = {
  navy: [31, 45, 70],
  ink: [35, 49, 73],
  muted: [113, 124, 142],
  pale: [246, 246, 250],
  row: [245, 247, 250],
  coral: [240, 153, 130],
  hydro: [224, 239, 248],
  path: [250, 234, 220],
  beds: [242, 238, 251],
  bed: [189, 178, 224],
};

function drawHeader(pdf, title, subtitle) {
  pdf.setFillColor(...COLORS.navy);
  pdf.rect(0, 0, 210, 47, 'F');
  pdf.setFillColor(...COLORS.coral);
  pdf.roundedRect(15, 11, 9, 9, 2, 2, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(20);
  pdf.text('GrowSpace', 29, 19);
  pdf.setTextColor(225, 228, 238);
  pdf.setFontSize(10);
  pdf.text(title, 15, 30);
  pdf.setFontSize(9);
  pdf.text(subtitle, 15, 38);
}

function drawFooter(pdf, page) {
  pdf.setDrawColor(224, 227, 233);
  pdf.setLineWidth(0.25);
  pdf.line(15, 281, 195, 281);
  pdf.setTextColor(...COLORS.muted);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  pdf.text('GrowSpace  /  Planning concept', 15, 288);
  pdf.text(String(page).padStart(2, '0'), 195, 288, { align: 'right' });
}

function drawSiteAllocation(pdf, inputs, beds) {
  const { ghLength, ghWidth } = inputs;
  const frame = { x: 32, y: 122, w: 48, h: 60 };
  const hydroWidth = Math.max(0, Math.min(ghWidth, Number(inputs.hydroWidth) || 0));
  const walkwayWidth = Math.max(0, Math.min(ghWidth - hydroWidth, Number(inputs.walkwayWidth) || 0));
  const hydro = frame.w * hydroWidth / ghWidth;
  const path = frame.w * walkwayWidth / ghWidth;

  pdf.setFillColor(251, 252, 255);
  pdf.roundedRect(15, 109, 84, 84, 2, 2, 'F');
  pdf.setTextColor(...COLORS.muted);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(6.5);
  pdf.text(`${formatNumber(ghWidth)} m wide`, frame.x + frame.w / 2, 120, { align: 'center' });
  pdf.text(`${formatNumber(ghLength)} m long`, 23, frame.y + frame.h / 2, { angle: 90, align: 'center' });

  pdf.setFillColor(...COLORS.hydro);
  pdf.rect(frame.x, frame.y, hydro, frame.h, 'F');
  pdf.setFillColor(...COLORS.path);
  pdf.rect(frame.x + hydro, frame.y, path, frame.h, 'F');
  pdf.setFillColor(...COLORS.beds);
  pdf.rect(frame.x + hydro + path, frame.y, frame.w - hydro - path, frame.h, 'F');

  if (hydroWidth > 0) {
    const channelCount = Math.min(7, Math.max(1, Math.floor(hydroWidth / 0.4)));
    pdf.setDrawColor(159, 198, 215);
    pdf.setLineWidth(0.8);
    for (let index = 0; index < channelCount; index += 1) {
      const channelX = frame.x + hydro * (index + 1) / (channelCount + 1);
      pdf.line(channelX, frame.y + 2, channelX, frame.y + frame.h - 2);
    }
  }

  beds.forEach((bed, index) => {
    const bedX = frame.x + (bed.x / ghWidth) * frame.w;
    const bedY = frame.y + (bed.y / ghLength) * frame.h;
    const bedW = (bed.w / ghWidth) * frame.w;
    const bedH = (bed.l / ghLength) * frame.h;
    pdf.setFillColor(...COLORS.bed);
    pdf.setDrawColor(137, 124, 181);
    pdf.setLineWidth(0.3);
    pdf.roundedRect(bedX, bedY, Math.max(0.45, bedW), Math.max(0.45, bedH), 0.8, 0.8, 'FD');
    if (bedW > 4 && bedH > 3) {
      pdf.setTextColor(61, 55, 101);
      pdf.setFontSize(5);
      pdf.text(`B${index + 1}`, bedX + bedW / 2, bedY + bedH / 2 + 1, { align: 'center' });
    }
  });

  pdf.setDrawColor(119, 133, 155);
  pdf.setLineWidth(0.4);
  pdf.rect(frame.x, frame.y, frame.w, frame.h);
  pdf.setFontSize(6);
  pdf.setTextColor(82, 97, 124);
  if (hydro > 7) pdf.text('HYDRO', frame.x + hydro / 2, 188, { align: 'center' });
  if (path > 5) pdf.text('PATH', frame.x + hydro + path / 2, 188, { align: 'center' });
  const bedZone = frame.w - hydro - path;
  if (bedZone > 7) pdf.text('BEDS', frame.x + hydro + path + bedZone / 2, 188, { align: 'center' });
}

function addSchedulePage(pdf, autoTable, data) {
  pdf.addPage();
  drawHeader(pdf, 'Bed-by-bed schedule', '');
  autoTable(pdf, {
    startY: 37,
    margin: { top: 37, left: 15, right: 15, bottom: 20 },
    head: [['Bed', 'X (m)', 'Y (m)', 'L (m)', 'W (m)', 'Media (L)', 'Plants']],
    body: data.result.bedRows.map((bed) => [
      bed.no,
      formatNumber(bed.x, 2),
      formatNumber(bed.y, 2),
      formatNumber(bed.l, 2),
      formatNumber(bed.w, 2),
      formatNumber(bed.volume, 0),
      bed.capacity,
    ]),
    theme: 'striped',
    headStyles: { fillColor: COLORS.navy, textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: COLORS.row },
    styles: { font: 'helvetica', fontSize: 9, cellPadding: 3.2, textColor: [80, 80, 80] },
    didDrawPage: ({ pageNumber }) => {
      if (pageNumber > 1) drawHeader(pdf, 'Bed-by-bed schedule', '');
      drawFooter(pdf, pageNumber + 1);
    },
  });
  if (!data.result.bedRows.length) drawFooter(pdf, 2);
}

export async function generatePlanningPdf(data) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const inputs = data.inputs;
  const cropName = CROPS[inputs.cropSelect]?.name || inputs.cropSelect;
  const subtitle = `${data.name} | ${data.date}`;

  drawHeader(pdf, 'GREENHOUSE PLANNING REPORT', subtitle);

  const cards = [
    ['RAISED BEDS', String(data.result.count)],
    ['GROWING MEDIA', `${formatNumber(data.result.liters, 0)} L`],
    ['PLANT CAPACITY', String(data.result.plants)],
  ];
  cards.forEach(([label, value], index) => {
    const x = 15 + index * 62;
    pdf.setFillColor(...COLORS.pale);
    pdf.roundedRect(x, 55, 56, 28, 2.5, 2.5, 'F');
    pdf.setTextColor(103, 104, 141);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.text(label, x + 4, 64);
    pdf.setTextColor(...COLORS.ink);
    pdf.setFontSize(16);
    pdf.text(value, x + 4, 76);
  });

  pdf.setTextColor(...COLORS.ink);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(14);
  pdf.text('Site allocation', 15, 97);
  pdf.setTextColor(111, 125, 149);
  pdf.setFontSize(8.5);
  pdf.text('Top-view schematic (not to scale for construction)', 15, 103);
  drawSiteAllocation(pdf, inputs, data.beds);

  pdf.setTextColor(...COLORS.ink);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(13);
  pdf.text('Planning inputs', 107, 113);
  autoTable(pdf, {
    startY: 117,
    margin: { left: 107, right: 15 },
    tableWidth: 88,
    theme: 'plain',
    body: [
      ['Greenhouse dimensions', `${formatNumber(inputs.ghLength)} × ${formatNumber(inputs.ghWidth)} m`],
      ['Total greenhouse area', `${formatNumber(inputs.ghLength * inputs.ghWidth)} m²`],
      ['Existing hydroponic width', `${formatNumber(inputs.hydroWidth)} m`],
      ['Walkway width', `${formatNumber(inputs.walkwayWidth)} m`],
      ['Available planting strip', `${formatNumber(data.result.stripArea)} m²`],
      ['Crop', cropName],
      ['Example planting spacing', `${formatNumber(data.result.spacing * 100, 0)} cm`],
      ['Raised beds', String(data.result.count)],
      ['Growing media', `${formatNumber(data.result.liters, 0)} L`],
    ],
    columnStyles: { 0: { cellWidth: 53 }, 1: { cellWidth: 35, fontStyle: 'bold' } },
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      textColor: [42, 54, 78],
      cellPadding: { top: 1.7, right: 2, bottom: 1.7, left: 2 },
      minCellHeight: 6.7,
    },
    alternateRowStyles: { fillColor: COLORS.row },
  });

  pdf.setTextColor(...COLORS.ink);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(13);
  pdf.text('Material cost breakdown', 15, 202);
  autoTable(pdf, {
    startY: 207,
    margin: { left: 15, right: 15 },
    head: [['Category', 'Estimated cost (Rp)']],
    body: [
      ['Raised bed frames', formatMoney(data.result.frames)],
      ['Growing media', formatMoney(data.result.media)],
      ['Additional materials', formatMoney(data.result.extra)],
      ['Total', formatMoney(data.result.total)],
    ],
    theme: 'grid',
    headStyles: { fillColor: [46, 61, 89], textColor: [255, 255, 255], fontStyle: 'bold' },
    styles: { font: 'helvetica', fontSize: 9, cellPadding: 3, textColor: [80, 80, 80] },
    columnStyles: { 1: { halign: 'right' } },
    didParseCell: (hook) => {
      if (hook.section === 'body' && hook.row.index === 3) {
        hook.cell.styles.fillColor = [250, 230, 222];
        hook.cell.styles.fontStyle = 'bold';
      }
    },
  });

  const assumptions = 'ASSUMPTIONS: Dimensions and unit prices are user-entered estimates. Confirm site clearances, crop spacing and supplier quotes before construction. No AI prediction is used.';
  pdf.setTextColor(...COLORS.muted);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.5);
  pdf.text(pdf.splitTextToSize(assumptions, 180), 15, 258);
  drawFooter(pdf, 1);

  addSchedulePage(pdf, autoTable, data);
  pdf.save(`GrowSpace-${(data.name || 'Planning-Report').replace(/[^a-z0-9_-]+/gi, '-').slice(0, 60)}.pdf`);
}
