import test from 'node:test';
import assert from 'node:assert/strict';
import { strFromU8, unzipSync } from 'fflate';
import { createWorkbook } from './xlsx.js';

test('creates a two-sheet Excel workbook and safely escapes text cells', async () => {
  const blob = createWorkbook([
    { name: 'Summary', rows: [['Title'], ['<Plan & budget>', 42]] },
    { name: 'Beds', rows: [['Bed', 'Plants'], [1, 25]] },
  ]);
  const archive = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  const sheet = strFromU8(archive['xl/worksheets/sheet1.xml']);
  const workbook = strFromU8(archive['xl/workbook.xml']);
  assert.match(workbook, /name="Summary"/);
  assert.match(workbook, /name="Beds"/);
  assert.match(sheet, /&lt;Plan &amp; budget&gt;/);
  assert.match(sheet, /<v>42<\/v>/);
});

test('rejects invalid and duplicate worksheet names', () => {
  assert.throws(() => createWorkbook([]), /At least one worksheet/);
  assert.throws(() => createWorkbook([
    { name: 'Summary', rows: [] },
    { name: 'Summary', rows: [] },
  ]), /must be unique/);
});
