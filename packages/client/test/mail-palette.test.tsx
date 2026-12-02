import {
  MAIL_PAPER,
  type MailPaletteTokens,
  readMailPalette,
  useMailPalette,
} from '@relay/client/mail-html';
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

const TOKENS: MailPaletteTokens = {
  background: '--surface',
  text: '--ink',
  link: '--link',
  muted: '--quiet',
  line: '--rule',
};

const THEMES = [
  "[data-theme='night']{--surface:#101319;--ink:#f1f3f8;--link:#8ea2ff;--quiet:#9096a6;--rule:#252b39}",
  "[data-theme='day']{--surface:#fcfcfd;--ink:#15171c;--link:#3651d9;--quiet:#5b6170;--rule:#dadde4}",
  "[data-theme='broken']{--surface:#fcfcfd;--ink:url(x);--link:#3651d9;--quiet:#5b6170;--rule:#dadde4}",
].join('');

const useTheme = (theme: string): void => {
  const style = document.createElement('style');
  style.textContent = THEMES;
  document.head.append(style);
  document.documentElement.dataset.theme = theme;
};

const rootStyle = (): CSSStyleDeclaration => getComputedStyle(document.documentElement);

describe('mail palette from the app theme', () => {
  afterEach(() => {
    document.head.replaceChildren();
    delete document.documentElement.dataset.theme;
  });

  it('reads a dark palette from the theme properties', () => {
    useTheme('night');

    expect(readMailPalette(rootStyle(), TOKENS)).toEqual({
      scheme: 'dark',
      background: '#101319',
      text: '#f1f3f8',
      link: '#8ea2ff',
      muted: '#9096a6',
      line: '#252b39',
    });
  });

  it('reads a light palette from the theme properties', () => {
    useTheme('day');

    expect(readMailPalette(rootStyle(), TOKENS)).toMatchObject({
      scheme: 'light',
      background: '#fcfcfd',
    });
  });

  it.each(['broken', 'missing'])('falls back to the light paper for a %s theme', (theme) => {
    useTheme(theme);

    expect(readMailPalette(rootStyle(), TOKENS)).toBe(MAIL_PAPER);
  });

  it('follows the theme when the app switches it', async () => {
    useTheme('night');
    const { result } = renderHook(() => useMailPalette(TOKENS));
    const first = result.current;

    expect(first.scheme).toBe('dark');
    await act(async () => {
      document.documentElement.dataset.theme = 'day';
      await Promise.resolve();
    });
    expect(result.current).toMatchObject({ scheme: 'light', text: '#15171c' });

    await act(async () => {
      document.documentElement.dataset.theme = 'night';
      await Promise.resolve();
    });
    expect(result.current).toEqual(first);
  });
});
