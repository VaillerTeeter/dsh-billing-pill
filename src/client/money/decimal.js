const MAX_USER_AMOUNT_DECIMALS = 8;

function isAsciiDigits(text) {
  if (text.length === 0) {
    return false;
  }
  for (let index = 0; index < text.length; index += 1) {
    const code = text.codePointAt(index);
    if (code < 48 || code > 57) {
      return false;
    }
  }
  return true;
}

function splitUnsignedDecimal(text) {
  const dot = text.indexOf('.');
  const whole = dot === -1 ? text : text.slice(0, dot);
  if (!isAsciiDigits(whole)) {
    return null;
  }
  const fraction = dot === -1 ? '' : text.slice(dot + 1);
  const hasValidFraction = dot === -1 || isAsciiDigits(fraction);
  return hasValidFraction ? { whole, fraction } : null;
}

export function parseDecimal(value) {
  if (typeof value !== 'string') {
    return null;
  }
  const text = value.trim();
  const negative = text.startsWith('-');
  const unsigned = negative ? text.slice(1) : text;
  const parts = splitUnsignedDecimal(unsigned);
  if (parts === null) {
    return null;
  }
  let units = BigInt(parts.whole + parts.fraction);
  if (negative) {
    units = -units;
  }
  return { units, scale: parts.fraction.length };
}

export function sumDecimals(values) {
  const parsed = [];
  for (const value of values) {
    const decimal = parseDecimal(value);
    if (decimal !== null) {
      parsed.push(decimal);
    }
  }
  if (parsed.length === 0) {
    return { units: 0n, scale: 0 };
  }
  const scale = Math.max(...parsed.map((item) => item.scale));
  let units = 0n;
  for (const item of parsed) {
    units += item.units * 10n ** BigInt(scale - item.scale);
  }
  return { units, scale };
}

function alignedUnits(decimal, scale) {
  return decimal.units * 10n ** BigInt(scale - decimal.scale);
}

export function compareDecimals(left, right) {
  const scale = Math.max(left.scale, right.scale);
  const a = alignedUnits(left, scale);
  const b = alignedUnits(right, scale);
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
}

export function subtractDecimals(left, right) {
  const scale = Math.max(left.scale, right.scale);
  return { units: alignedUnits(left, scale) - alignedUnits(right, scale), scale };
}

export function addDecimals(left, right) {
  const scale = Math.max(left.scale, right.scale);
  return { units: alignedUnits(left, scale) + alignedUnits(right, scale), scale };
}

function groupDigits(digits) {
  const groups = [];
  for (let end = digits.length; end > 0; end -= 3) {
    groups.unshift(digits.slice(Math.max(0, end - 3), end));
  }
  return groups.join(',');
}

/**
Truncate toward zero to `digits` decimal places and add digit grouping.
@param {object} decimal - Fixed-point decimal value with BigInt units and scale.
@param {number} digits - Number of fraction digits to keep.
@returns {string} Formatted amount with digit grouping and the requested precision.
*/
export function decimalToFixed(decimal, digits) {
  const scaled =
    decimal.scale > digits
      ? decimal.units / 10n ** BigInt(decimal.scale - digits)
      : decimal.units * 10n ** BigInt(digits - decimal.scale);
  const isNegative = scaled < 0n;
  const absolute = isNegative ? -scaled : scaled;
  const base = 10n ** BigInt(digits);
  const whole = absolute / base;
  const fraction = String(absolute % base).padStart(digits, '0');
  const grouped = groupDigits(String(whole));
  return `${isNegative ? '-' : ''}${grouped}.${fraction}`;
}

export function formatWalletAmount(decimal, symbol) {
  if (decimal.units === 0n) {
    return `${symbol}0.00`;
  }
  if (decimal.units > 0n && decimal.units * 100n < 10n ** BigInt(decimal.scale)) {
    return `<${symbol}0.01`;
  }
  return `${symbol}${decimalToFixed(decimal, 2)}`;
}

/**
Plain editable number (no currency symbol or grouping), e.g. 1234.50 → "1234.5".
@param {object} decimal - Fixed-point decimal value with BigInt units and scale.
@returns {string} Plain decimal text without grouping or trailing fraction zeros.
*/
export function decimalToPlainString(decimal) {
  const isNegative = decimal.units < 0n;
  const absolute = isNegative ? -decimal.units : decimal.units;
  const digits = absolute.toString().padStart(decimal.scale + 1, '0');
  const whole = decimal.scale === 0 ? digits : digits.slice(0, -decimal.scale);
  const fractionDigits = decimal.scale === 0 ? '' : digits.slice(-decimal.scale);
  let fractionEnd = fractionDigits.length;
  while (fractionEnd > 0 && fractionDigits.at(fractionEnd - 1) === '0') {
    fractionEnd -= 1;
  }
  const fraction = fractionDigits.slice(0, fractionEnd);
  const sign = isNegative ? '-' : '';
  const fractionPart = fraction === '' ? '' : `.${fraction}`;
  return `${sign}${whole}${fractionPart}`;
}

/**
Parse a user-typed non-negative CNY amount (commas and spaces ignored, max 8 decimals).
@param {unknown} value - Raw user input from the amount field.
@returns {object | null} Parsed decimal value with BigInt units and scale, or null when invalid.
*/
export function parseUserAmount(value) {
  if (typeof value !== 'string') {
    return null;
  }
  const normalized = value.trim().replaceAll(/[\s,，]/g, '');
  const parts = splitUnsignedDecimal(normalized);
  if (parts === null || parts.fraction.length > MAX_USER_AMOUNT_DECIMALS) {
    return null;
  }
  try {
    return { units: BigInt(parts.whole + parts.fraction), scale: parts.fraction.length };
  } catch {
    return null;
  }
}
