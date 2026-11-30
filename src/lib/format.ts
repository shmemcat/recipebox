const UNICODE_FRACTIONS: Array<[number, string]> = [
  [1 / 8, "⅛"],
  [1 / 4, "¼"],
  [1 / 3, "⅓"],
  [3 / 8, "⅜"],
  [1 / 2, "½"],
  [5 / 8, "⅝"],
  [2 / 3, "⅔"],
  [3 / 4, "¾"],
  [7 / 8, "⅞"]
];

export function formatQuantity(quantity: number | null, scale = 1): string {
  if (quantity === null || Number.isNaN(quantity)) return "";
  const value = quantity * scale;
  if (value <= 0) return "";

  // Round large metric quantities cleanly (e.g. grams, ml).
  if (value >= 25) {
    return Number.isInteger(value) ? String(value) : String(Math.round(value * 10) / 10);
  }

  const whole = Math.floor(value);
  const remainder = value - whole;

  if (remainder < 0.04) {
    return whole === 0 ? "" : String(whole);
  }
  if (remainder > 0.96) {
    return String(whole + 1);
  }

  for (const [frac, glyph] of UNICODE_FRACTIONS) {
    if (Math.abs(remainder - frac) < 0.045) {
      return whole > 0 ? `${whole}${glyph}` : glyph;
    }
  }

  return String(Math.round(value * 100) / 100);
}

export function formatDuration(minutes: number | null): string {
  if (minutes === null || minutes <= 0) return "";
  if (minutes < 60) return `${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem === 0 ? `${hrs} hr` : `${hrs} hr ${rem} min`;
}

const PLURAL_PAIRS: Array<[string, string]> = [
  ["cup", "cups"],
  ["clove", "cloves"],
  ["sprig", "sprigs"],
  ["leaf", "leaves"],
  ["stick", "sticks"],
  ["quart", "quarts"],
  ["cutlet", "cutlets"],
  ["slice", "slices"],
  ["can", "cans"],
  ["package", "packages"],
  ["bunch", "bunches"],
  ["serving", "servings"],
  ["square", "squares"],
  ["cookie", "cookies"]
];

export function formatUnit(unit: string | null, quantity: number | null, scale = 1): string {
  if (!unit) return "";
  if (quantity === null || Number.isNaN(quantity)) return unit;
  const scaled = quantity * scale;
  const lower = unit.toLowerCase();
  for (const [singular, plural] of PLURAL_PAIRS) {
    if (lower === singular || lower === plural) {
      return scaled > 1.01 ? plural : singular;
    }
  }
  return unit;
}

export function formatServings(
  servings: { amount: number | null; unit: string | null } | null,
  scale = 1
): string {
  if (!servings || servings.amount === null) return "";
  const formatted = formatQuantity(servings.amount, scale);
  const unit = formatUnit(servings.unit || "servings", servings.amount, scale);
  return `${formatted} ${unit}`.trim();
}
