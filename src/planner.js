export const DEFAULT_INPUTS = {
  ghLength: 0,
  ghWidth: 0,
  hydroWidth: 0,
  walkwayWidth: 0,
  bedLength: 0,
  bedWidth: 0,
  bedDepth: 0,
  bedGap: 0.5,
  edgeMargin: 0.1,
  cropSelect: 'lettuce',
  frameType: 'aac',
  mediaType: 'soil20',
  frameCost: 0,
  mediaCost: 0,
  extraCost: 0,
  budget: 0,
};

export const CROPS = {
  lettuce: { name: 'Lettuce', spacing: 0.25 },
  kangkung: { name: 'Kangkung', spacing: 0.2 },
  pakcoy: { name: 'Pakcoy', spacing: 0.25 },
  spinach: { name: 'Bayam', spacing: 0.2 },
};

export const formatNumber = (value, digits = 1) => Number(value).toLocaleString('en-US', { maximumFractionDigits: digits });
export const formatMoney = (value) => `Rp ${Math.round(value).toLocaleString('id-ID')}`;

export function geometry(inputs) {
  return {
    x0: Number(inputs.hydroWidth) + Number(inputs.walkwayWidth),
    width: Number(inputs.ghWidth) - Number(inputs.hydroWidth) - Number(inputs.walkwayWidth),
  };
}

export function isBedValid(bed, inputs, others) {
  const { x0 } = geometry(inputs);
  const gap = Number(inputs.bedGap);
  if (!['x', 'y', 'w', 'l'].every((key) => Number.isFinite(Number(bed[key])))) return false;
  if (bed.x < x0 - 1e-6 || bed.y < 0 || bed.w <= 0 || bed.l <= 0
    || bed.x + bed.w > inputs.ghWidth + 1e-6 || bed.y + bed.l > inputs.ghLength + 1e-6) return false;
  return others.every((other) => !(bed.x < other.x + other.w + gap - 1e-6
    && bed.x + bed.w + gap > other.x + 1e-6
    && bed.y < other.y + other.l + gap - 1e-6
    && bed.y + bed.l + gap > other.y + 1e-6));
}

export function calculatePlan(inputs, beds, catalog = null, basis = 'average') {
  const values = Object.fromEntries(Object.entries(inputs).map(([key, value]) => [
    key,
    ['cropSelect', 'frameType', 'mediaType'].includes(key) ? value : Number(value || 0),
  ]));
  const { width: stripWidth } = geometry(values);
  const spacing = CROPS[values.cropSelect]?.spacing || 0.25;
  const bedRows = beds.map((bed, index) => {
    const volume = bed.w * bed.l * values.bedDepth * 1000;
    const rows = Math.max(0, Math.floor((bed.w - 2 * values.edgeMargin + 1e-9) / spacing));
    const columns = Math.max(0, Math.floor((bed.l - 2 * values.edgeMargin + 1e-9) / spacing));
    return { no: index + 1, ...bed, volume, capacity: rows * columns };
  });
  const liters = bedRows.reduce((sum, bed) => sum + bed.volume, 0);
  const plants = bedRows.reduce((sum, bed) => sum + bed.capacity, 0);
  const area = beds.reduce((sum, bed) => sum + bed.w * bed.l, 0);
  const frameProduct = catalog?.frames?.find((item) => item.id === values.frameType);
  const mediaProduct = catalog?.media?.find((item) => item.id === values.mediaType);
  const quote = (product) => {
    if (!product?.quotes?.length) return null;
    const prices = product.quotes.map((entry) => Number(entry.price)).filter((price) => Number.isFinite(price) && price > 0);
    if (!prices.length) return null;
    return {
      low: Math.min(...prices),
      average: prices.reduce((sum, price) => sum + price, 0) / prices.length,
      high: Math.max(...prices),
      product,
    };
  };
  const frameQuote = quote(frameProduct);
  const mediaQuote = quote(mediaProduct);
  const frameUnits = frameProduct && frameQuote
    ? beds.reduce((sum, bed) => sum
      + Math.ceil((2 * (bed.w + bed.l) - 1e-8) / frameProduct.step_m)
      * Math.ceil((values.bedDepth - 1e-8) / frameProduct.layer_height_m), 0)
    : 0;
  const mediaUnits = mediaProduct && mediaQuote ? Math.ceil((liters - 1e-8) / mediaProduct.pack_l) : 0;
  const hasCatalogQuotes = Boolean(frameQuote && mediaQuote);
  const frames = hasCatalogQuotes ? frameUnits * frameQuote[basis] : beds.length * values.frameCost;
  const media = hasCatalogQuotes ? mediaUnits * mediaQuote[basis] : (liters / 10) * values.mediaCost;
  const extra = beds.length * values.extraCost;

  let error = '';
  if (values.ghLength <= 0 || values.ghLength > 100 || values.ghWidth <= 0 || values.ghWidth > 50) error = 'Enter valid greenhouse dimensions.';
  else if (values.hydroWidth < 0 || values.walkwayWidth < 0 || stripWidth <= 0) error = 'Hydroponics and walkway leave no available strip.';
  else if (values.bedLength <= 0 || values.bedWidth <= 0 || values.bedDepth <= 0 || values.bedGap < 0 || values.edgeMargin < 0) error = 'Check bed dimensions and planting margins.';
  else if (values.bedLength > values.ghLength || values.bedWidth > stripWidth) error = 'Bed dimensions exceed the available strip.';
  else if (values.edgeMargin * 2 >= values.bedWidth || values.edgeMargin * 2 >= values.bedLength) error = 'Planting margins leave no growing area.';
  else if (!CROPS[values.cropSelect]) error = 'Invalid crop.';
  else if (['frameCost', 'mediaCost', 'extraCost', 'budget'].some((key) => values[key] < 0)) error = 'Costs and budget must be nonnegative.';
  else if (!beds.length) error = 'Add at least one raised bed before saving or exporting.';
  else if (beds.some((bed, index) => !isBedValid(bed, values, beds.filter((_, otherIndex) => otherIndex !== index)))) {
    error = 'Some beds overlap, exceed the available area, or violate the bed-gap clearance.';
  }

  return {
    error,
    count: beds.length,
    liters,
    plants,
    area,
    spacing,
    frames,
    media,
    extra,
    total: frames + media + extra,
    stripArea: stripWidth * values.ghLength,
    bedRows,
    frameUnits,
    mediaUnits,
    frameQuote,
    mediaQuote,
  };
}
