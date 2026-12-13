import type { Rgba } from './css-color';

export interface Hsla {
  readonly h: number;
  readonly s: number;
  readonly l: number;
  readonly a: number;
}

const hueOf = (r: number, g: number, b: number, max: number, delta: number): number => {
  if (delta === 0) {
    return 0;
  }
  if (max === r) {
    return (((g - b) / delta + 6) % 6) * 60;
  }
  if (max === g) {
    return ((b - r) / delta + 2) * 60;
  }
  return ((r - g) / delta + 4) * 60;
};

export const toHsla = ({ r, g, b, a }: Rgba): Hsla => {
  const [red, green, blue] = [r / 255, g / 255, b / 255];
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const delta = max - min;
  const l = (max + min) / 2;
  const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
  return { h: hueOf(red, green, blue, max, delta), s, l, a };
};

const channelOf = ({ h, s, l }: Hsla, offset: number): number => {
  const k = (offset + h / 30) % 12;
  const amount = s * Math.min(l, 1 - l);
  return Math.round((l - amount * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255);
};

export const fromHsla = (color: Hsla): Rgba => ({
  r: channelOf(color, 0),
  g: channelOf(color, 8),
  b: channelOf(color, 4),
  a: color.a,
});
