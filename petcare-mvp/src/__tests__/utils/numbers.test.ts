import { parseDecimal } from '../../utils/numbers';

describe('parseDecimal', () => {
  it('reads a decimal comma as well as a point', () => {
    expect(parseDecimal('1250,50')).toBe(1250.5);
    expect(parseDecimal('24,5')).toBe(24.5);
    expect(parseDecimal('99.99')).toBe(99.99);
    expect(parseDecimal(' 12 ')).toBe(12);
  });

  it('reads thousands separators in both styles', () => {
    expect(parseDecimal('1.250,50')).toBe(1250.5);
    expect(parseDecimal('1,250.50')).toBe(1250.5);
  });

  it('gives NaN for empty or non-numeric input', () => {
    expect(parseDecimal('')).toBeNaN();
    expect(parseDecimal('abc')).toBeNaN();
    expect(parseDecimal('12kg')).toBeNaN();
  });
});
