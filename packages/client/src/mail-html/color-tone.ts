import type { Rgba } from './css-color';

const NEUTRAL_CHROMA = 0.1;
const BLANK_LIGHTNESS = 0.94;
const BLANK_ALPHA = 0.05;
const DARK_LIGHTNESS = 0.33;
const MID_LIGHTNESS = 0.75;
const BOTH_SCHEMES_MIN = 0.1;
const BOTH_SCHEMES_MAX = 0.3;
const DARK_SURFACE = 0.2;

export type TextTone = 'dark' | 'mid' | 'light' | 'vivid';

const channels = ({ r, g, b }: Rgba): number[] => [r / 255, g / 255, b / 255];

const chromaOf = (color: Rgba): number =>
  Math.max(...channels(color)) - Math.min(...channels(color));

const lightnessOf = (color: Rgba): number =>
  (Math.max(...channels(color)) + Math.min(...channels(color))) / 2;

const linear = (value: number): number =>
  value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;

export const luminanceOf = (color: Rgba): number => {
  const [r = 0, g = 0, b = 0] = channels(color).map(linear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export const contrastOf = (first: Rgba, second: Rgba): number => {
  const [light, dark] = [luminanceOf(first), luminanceOf(second)].sort((a, b) => b - a);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
};

export const isNeutral = (color: Rgba): boolean => chromaOf(color) <= NEUTRAL_CHROMA;

export const isBlankBackgroundColor = (color: Rgba): boolean =>
  color.a <= BLANK_ALPHA || (isNeutral(color) && lightnessOf(color) >= BLANK_LIGHTNESS);

export const isDarkSurface = (color: Rgba): boolean => luminanceOf(color) < DARK_SURFACE;

export const readsOnBothSchemes = (color: Rgba): boolean => {
  const luminance = luminanceOf(color);
  return luminance >= BOTH_SCHEMES_MIN && luminance <= BOTH_SCHEMES_MAX;
};

export const textToneOf = (color: Rgba): TextTone => {
  if (!isNeutral(color)) {
    return 'vivid';
  }
  const lightness = lightnessOf(color);
  if (lightness < DARK_LIGHTNESS) {
    return 'dark';
  }
  return lightness < MID_LIGHTNESS ? 'mid' : 'light';
};
