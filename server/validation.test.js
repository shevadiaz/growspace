import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePlan } from './validation.js';

const plan = {
  name: 'Test greenhouse',
  inputs: {
    ghLength: 20, ghWidth: 5, hydroWidth: 2.5, walkwayWidth: 1,
    bedLength: 3, bedWidth: 1.2, bedDepth: 0.3, bedGap: 0.5,
    edgeMargin: 0.1, cropSelect: 'lettuce', frameType: 'aac', mediaType: 'soil20',
    frameCost: 0, mediaCost: 0, extraCost: 0, budget: 0,
  },
  beds: [{ x: 3.5, y: 0, w: 1.2, l: 3 }],
};

test('accepts a valid plan and normalizes numeric values', () => {
  const result = validatePlan({ ...plan, inputs: { ...plan.inputs, ghLength: '20' } });
  assert.equal(result.error, undefined);
  assert.equal(result.value.inputs.ghLength, 20);
});

test('rejects overlapping or too-close beds', () => {
  const result = validatePlan({
    ...plan,
    beds: [plan.beds[0], { x: 3.5, y: 3.2, w: 1.2, l: 3 }],
  });
  assert.equal(result.error, 'Beds overlap or violate bed-gap clearance');
});

test('rejects a bed outside the usable greenhouse footprint', () => {
  const result = validatePlan({ ...plan, beds: [{ x: 2, y: 0, w: 1, l: 3 }] });
  assert.equal(result.error, 'Raised bed is outside the available footprint');
});
