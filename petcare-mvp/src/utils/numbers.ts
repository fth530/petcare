/**
 * Reads a number typed by the user, accepting a decimal comma ("24,5") as well as a point.
 * Turkish and most European keyboards type a comma, which parseFloat cut off ("1250,50" → 1250).
 * Returns NaN for empty or non-numeric input.
 */
export function parseDecimal(input: string): number {
  const s = input.trim().replace(/\s/g, '');
  if (!s) return NaN;
  // "1.250,50" (thousands point, decimal comma) and "1,250.50" (thousands comma) both read as 1250.5.
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  let normalized = s;
  if (lastComma > -1 && lastDot > -1) {
    normalized = lastComma > lastDot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (lastComma > -1) {
    normalized = s.replace(',', '.');
  }
  return /^-?\d*\.?\d+$/.test(normalized) || /^-?\d+\.$/.test(normalized) ? parseFloat(normalized) : NaN;
}
