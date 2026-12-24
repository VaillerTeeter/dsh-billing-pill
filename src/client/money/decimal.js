export function parseDecimal(value) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(text)) return null;
  const negative = text.startsWith('-');
  const unsigned = negative ? text.slice(1) : text;
  const dot = unsigned.indexOf('.');
  const whole = dot < 0 ? unsigned : unsigned.slice(0, dot);
  const fraction = dot < 0 ? '' : unsigned.slice(dot + 1);
  let units = BigInt(whole + fraction);
  if (negative) units = -units;
  return { units, scale: fraction.length };
}

export function sumDecimals(values) {
  const parsed = [];
  for (const value of values) {
    const decimal = parseDecimal(value);
    if (decimal !== null) parsed.push(decimal);
  }
  if (parsed.length === 0) return { units: 0n, scale: 0 };
  const scale = Math.max(...parsed.map(item => item.scale));
  let units = 0n;
  for (const item of parsed) units += item.units * (10n ** BigInt(scale - item.scale));
  return { units, scale };
}

function alignedUnits(decimal, scale) {
  return decimal.units * (10n ** BigInt(scale - decimal.scale));
}

export function compareDecimals(left, right) {
  const scale = Math.max(left.scale, right.scale);
  const a = alignedUnits(left, scale);
  const b = alignedUnits(right, scale);
  return a === b ? 0 : a < b ? -1 : 1;
}

export function subtractDecimals(left, right) {
  const scale = Math.max(left.scale, right.scale);
  return { units: alignedUnits(left, scale) - alignedUnits(right, scale), scale };
}

export function addDecimals(left, right) {
  const scale = Math.max(left.scale, right.scale);
  return { units: alignedUnits(left, scale) + alignedUnits(right, scale), scale };
}

/** Truncate toward zero to `digits` decimal places and add digit grouping. */
export function decimalToFixed(decimal, digits) {
  let scaled;
  if (decimal.scale > digits) scaled = decimal.units / (10n ** BigInt(decimal.scale - digits));
  else scaled = decimal.units * (10n ** BigInt(digits - decimal.scale));
  const negative = scaled < 0n;
  const absolute = negative ? -scaled : scaled;
  const base = 10n ** BigInt(digits);
  const whole = absolute / base;
  const fraction = (absolute % base).toString().padStart(digits, '0');
  const grouped = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${negative ? '-' : ''}${grouped}.${fraction}`;
}

export function formatWalletAmount(decimal, symbol) {
  if (decimal.units === 0n) return `${symbol}0.00`;
  if (decimal.units > 0n && decimal.units * 100n < 10n ** BigInt(decimal.scale)) return `<${symbol}0.01`;
  return `${symbol}${decimalToFixed(decimal, 2)}`;
}

/** Plain editable number (no currency symbol or grouping), e.g. 1234.50 → "1234.5". */
export function decimalToPlainString(decimal) {
  const negative = decimal.units < 0n;
  const absolute = negative ? -decimal.units : decimal.units;
  const digits = absolute.toString().padStart(decimal.scale + 1, '0');
  const whole = decimal.scale === 0 ? digits : digits.slice(0, -decimal.scale);
  const fraction = decimal.scale === 0 ? '' : digits.slice(-decimal.scale).replace(/0+$/, '');
  return `${negative ? '-' : ''}${whole}${fraction === '' ? '' : `.${fraction}`}`;
}

/** Parse a user-typed non-negative CNY amount (commas and spaces ignored, max 8 decimals). */
export function parseUserAmount(value) {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().replace(/[,\s，]/g, '');
  if (!/^\d+(?:\.\d{1,8})?$/.test(normalized)) return null;
  const dot = normalized.indexOf('.');
  const whole = dot < 0 ? normalized : normalized.slice(0, dot);
  const fraction = dot < 0 ? '' : normalized.slice(dot + 1);
  try {
    return { units: BigInt(whole + fraction), scale: fraction.length };
  } catch (_error) {
    return null;
  }
}
