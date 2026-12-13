import type { Rgba } from './css-color';

const LEGACY_HEX = /^(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

const hexOf = (channel: number): string => Math.round(channel).toString(16).padStart(2, '0');

export const colorText = ({ r, g, b, a }: Rgba): string => {
  if (a >= 1) {
    return `#${hexOf(r)}${hexOf(g)}${hexOf(b)}`;
  }
  return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${Number(a.toFixed(3))})`;
};

export const legacyColorValue = (value: string): string => {
  const plain = value.trim();
  return LEGACY_HEX.test(plain) ? `#${plain}` : plain;
};
