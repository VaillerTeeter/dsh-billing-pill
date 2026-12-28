export function serializeDecimal(decimal) {
  return { units: decimal.units.toString(), scale: decimal.scale };
}

export function reviveDecimal(value) {
  if (
    value === null ||
    typeof value !== 'object' ||
    typeof value.units !== 'string' ||
    !/^-?\d+$/.test(value.units) ||
    !Number.isSafeInteger(value.scale) ||
    value.scale < 0 ||
    value.scale > 18
  ) {
    return null;
  }
  try {
    return { units: BigInt(value.units), scale: value.scale };
  } catch {
    return null;
  }
}
