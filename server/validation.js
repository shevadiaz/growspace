const numericFields = [
  'ghLength',
  'ghWidth',
  'hydroWidth',
  'walkwayWidth',
  'bedLength',
  'bedWidth',
  'bedDepth',
  'bedGap',
  'edgeMargin',
  'frameCost',
  'mediaCost',
  'extraCost',
  'budget',
];
const crops = new Set(['lettuce', 'kangkung', 'pakcoy', 'spinach']);
const frameTypes = new Set(['aac', 'wood']);
const mediaTypes = new Set(['soil20']);

export function validatePlan(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { error: 'Invalid plan data' };
  }
  if (!value.inputs || typeof value.inputs !== 'object' || Array.isArray(value.inputs)
    || !Array.isArray(value.beds)) {
    return { error: 'Invalid plan data' };
  }

  const name = typeof value.name === 'string' ? value.name.trim() : '';
  if (!name || name.length > 240) return { error: 'Enter a plan name (up to 80 characters).' };
  if (value.beds.length > 80) return { error: 'Too many beds' };

  const inputs = { ...value.inputs };
  for (const key of numericFields) {
    const n = Number(inputs[key]);
    if (inputs[key] === undefined || inputs[key] === null || !Number.isFinite(n) || Math.abs(n) > 1e9) {
      return { error: `Invalid input: ${key}` };
    }
    inputs[key] = n;
  }
  if (inputs.ghLength <= 0 || inputs.ghLength > 100 || inputs.ghWidth <= 0 || inputs.ghWidth > 50
    || inputs.hydroWidth < 0 || inputs.walkwayWidth < 0
    || inputs.hydroWidth + inputs.walkwayWidth >= inputs.ghWidth
    || inputs.bedLength <= 0 || inputs.bedWidth <= 0 || inputs.bedDepth <= 0
    || inputs.bedGap < 0 || inputs.edgeMargin < 0
    || ['frameCost', 'mediaCost', 'extraCost', 'budget'].some((key) => inputs[key] < 0)) {
    return { error: 'Invalid greenhouse dimensions' };
  }

  if (!crops.has(inputs.cropSelect)) return { error: 'Invalid crop' };
  if (!frameTypes.has(inputs.frameType) || !mediaTypes.has(inputs.mediaType)) {
    return { error: 'Invalid material selection' };
  }

  const strip = inputs.hydroWidth + inputs.walkwayWidth;
  const beds = [];
  for (const bed of value.beds) {
    if (!bed || typeof bed !== 'object' || Array.isArray(bed)) return { error: 'Invalid bed' };
    const cleaned = {};
    for (const key of ['x', 'y', 'w', 'l']) {
      const n = Number(bed[key]);
      if (bed[key] === undefined || bed[key] === null || !Number.isFinite(n)) {
        return { error: 'Invalid bed geometry' };
      }
      cleaned[key] = Math.round(n * 1000) / 1000;
    }
    if (cleaned.w <= 0 || cleaned.l <= 0 || cleaned.x < strip - 0.001 || cleaned.y < 0
      || cleaned.x + cleaned.w > inputs.ghWidth + 0.001
      || cleaned.y + cleaned.l > inputs.ghLength + 0.001) {
      return { error: 'Raised bed is outside the available footprint' };
    }
    beds.push(cleaned);
  }

  for (let i = 0; i < beds.length; i += 1) {
    for (let j = i + 1; j < beds.length; j += 1) {
      const a = beds[i];
      const b = beds[j];
      const gap = inputs.bedGap;
      if (a.x < b.x + b.w + gap - 0.0001 && a.x + a.w + gap > b.x + 0.0001
        && a.y < b.y + b.l + gap - 0.0001 && a.y + a.l + gap > b.y + 0.0001) {
        return { error: 'Beds overlap or violate bed-gap clearance' };
      }
    }
  }

  return { value: { id: value.id, name: name.slice(0, 80), inputs, beds } };
}
