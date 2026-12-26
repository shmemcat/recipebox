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

const ASCII_FRACTIONS: Array<[number, string]> = [
  [1 / 8, "1/8"],
  [1 / 4, "1/4"],
  [1 / 3, "1/3"],
  [3 / 8, "3/8"],
  [1 / 2, "1/2"],
  [5 / 8, "5/8"],
  [2 / 3, "2/3"],
  [3 / 4, "3/4"],
  [7 / 8, "7/8"]
];

const UNICODE_TO_ASCII_FRACTION: Record<string, string> = {
  "⅛": " 1/8",
  "¼": " 1/4",
  "⅓": " 1/3",
  "⅜": " 3/8",
  "½": " 1/2",
  "⅝": " 5/8",
  "⅔": " 2/3",
  "¾": " 3/4",
  "⅞": " 7/8"
};

export function formatQuantityForInput(quantity: number | null): string {
  if (quantity === null || Number.isNaN(quantity) || quantity <= 0) return "";
  if (quantity >= 25) {
    return Number.isInteger(quantity) ? String(quantity) : String(Math.round(quantity * 10) / 10);
  }
  const whole = Math.floor(quantity);
  const remainder = quantity - whole;
  if (remainder < 0.02) return whole === 0 ? "" : String(whole);
  if (remainder > 0.98) return String(whole + 1);

  for (const [frac, label] of ASCII_FRACTIONS) {
    if (Math.abs(remainder - frac) < 0.02) {
      return whole > 0 ? `${whole} ${label}` : label;
    }
  }
  return String(Math.round(quantity * 100) / 100);
}

export function parseQuantityInput(raw: string): { ok: true; value: number | null } | { ok: false } {
  let text = raw.trim();
  if (!text) return { ok: true, value: null };

  for (const [glyph, replacement] of Object.entries(UNICODE_TO_ASCII_FRACTION)) {
    if (text.includes(glyph)) {
      text = text.replaceAll(glyph, replacement);
    }
  }
  text = text.replace(/\s+/g, " ").trim();

  // Mixed number: e.g. "1 1/2"
  const mixedMatch = text.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/);
  if (mixedMatch) {
    const whole = Number(mixedMatch[1]);
    const num = Number(mixedMatch[2]);
    const den = Number(mixedMatch[3]);
    if (den <= 0) return { ok: false };
    const value = whole + num / den;
    return value > 0 && Number.isFinite(value)
      ? { ok: true, value: Math.round(value * 1000) / 1000 }
      : { ok: false };
  }

  // Simple fraction: e.g. "3/4"
  const fracMatch = text.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (fracMatch) {
    const num = Number(fracMatch[1]);
    const den = Number(fracMatch[2]);
    if (den <= 0) return { ok: false };
    const value = num / den;
    return value > 0 && Number.isFinite(value)
      ? { ok: true, value: Math.round(value * 1000) / 1000 }
      : { ok: false };
  }

  // Integer or decimal: e.g. "2" or "1.5"
  if (/^\d+(?:\.\d+)?$/.test(text)) {
    const value = Number(text);
    return value > 0 && Number.isFinite(value) ? { ok: true, value } : { ok: false };
  }

  return { ok: false };
}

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
