import { palette, type PaletteToken } from '../palette';

const AA_NORMAL_TEXT = 4.5;

const channel = (hex: string, offset: number): number => {
  const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};

const luminance = (hex: string): number =>
  0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);

const contrastOf = (text: PaletteToken, background: PaletteToken): number => {
  const [lighter, darker] = [luminance(palette[text]), luminance(palette[background])].sort(
    (left, right) => right - left,
  );
  return ((lighter ?? 0) + 0.05) / ((darker ?? 0) + 0.05);
};

const PAIRS: readonly (readonly [PaletteToken, PaletteToken])[] = [
  ['accentInk', 'ok'],
  ['accentInk', 'warn'],
  ['accentInk', 'accent'],
  ['accent', 'raised'],
  ['accent', 'bg'],
  ['warn', 'bg'],
  ['bad', 'bg'],
  ['bad', 'raised'],
];

describe('palette contrast', () => {
  it('measures luminance on the WCAG scale', () => {
    expect(luminance('#ffffff')).toBeCloseTo(1);
    expect(luminance('#000000')).toBe(0);
  });

  it.each(PAIRS)('keeps %s text on %s at WCAG AA for normal text', (text, background) => {
    expect(contrastOf(text, background)).toBeGreaterThanOrEqual(AA_NORMAL_TEXT);
  });
});
