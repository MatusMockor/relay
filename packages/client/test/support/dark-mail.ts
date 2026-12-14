import {
  buildMailDocument,
  type MailLook,
  mailLook,
  type MailPalette,
} from '@relay/client/mail-html';
import { DARK } from './mail-fixtures';

export const DARK_DESIGNED = { darkDesigned: true } as const;

export const darkLookOf = (html: string, palette: MailPalette = DARK): MailLook =>
  mailLook(html, palette, DARK_DESIGNED);

export const darkDocumentOf = (html: string, allowRemote = true): Document => {
  const page = buildMailDocument(html, { allowRemote, look: darkLookOf(html) });
  return new DOMParser().parseFromString(page, 'text/html');
};

export const styleOf = (document: Document, selector: string): string =>
  document.querySelector(selector)?.getAttribute('style') ?? '';

export const declaredIn = (style: string, property: string): string =>
  style
    .split(';')
    .map((part) => part.split(':'))
    .find(([name]) => name?.trim().toLowerCase() === property)
    ?.slice(1)
    .join(':')
    .trim() ?? '';

const channels = (hex: string): number[] =>
  (hex.replace('#', '').match(/../g) ?? []).map((pair) => Number.parseInt(pair, 16) / 255);

const luminance = (hex: string): number => {
  const [r = 0, g = 0, b = 0] = channels(hex).map((value) =>
    value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export const contrast = (first: string, second: string): number => {
  const [light = 0, dark = 0] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
};

export const hueChannels = (hex: string): { r: number; g: number; b: number } => {
  const [r = 0, g = 0, b = 0] = channels(hex);
  return { r, g, b };
};

export const backdropOf = (style: string, fallback: string): string => {
  const value = declaredIn(style, 'background') || declaredIn(style, 'background-color');
  return /#[0-9a-f]{6}/i.exec(value)?.[0] ?? fallback;
};
