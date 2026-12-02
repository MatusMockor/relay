import { useSyncExternalStore } from 'react';
import type { MailPalette } from './mail-palette';
import { type MailPaletteTokens, readMailPalette } from './read-mail-palette';

const KEYS = ['scheme', 'background', 'text', 'link', 'muted', 'line'] as const;

const latest = new WeakMap<MailPaletteTokens, MailPalette>();

const subscribe = (onChange: () => void): (() => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true });
  return () => {
    observer.disconnect();
  };
};

const snapshotOf = (tokens: MailPaletteTokens): MailPalette => {
  const next = readMailPalette(getComputedStyle(document.documentElement), tokens);
  const previous = latest.get(tokens);
  if (previous !== undefined && KEYS.every((key) => previous[key] === next[key])) {
    return previous;
  }
  latest.set(tokens, next);
  return next;
};

export const useMailPalette = (tokens: MailPaletteTokens): MailPalette =>
  useSyncExternalStore(subscribe, () => snapshotOf(tokens));
