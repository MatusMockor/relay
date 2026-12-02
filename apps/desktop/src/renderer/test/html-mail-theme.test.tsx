// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { HtmlMailFrame } from '../src/features/thread/HtmlMailFrame';

const THEMES = [
  "[data-theme='dark']{--panel:#101319;--fg:#f1f3f8;--accent:#8ea2ff;--muted:#9096a6;--line:#252b39}",
  "[data-theme='light']{--panel:#fcfcfd;--fg:#15171c;--accent:#3651d9;--muted:#5b6170;--line:#dadde4}",
].join('');

const PLAIN =
  '<p style="color:#242424">Pozvánka na poradu</p><a href="https://relay.sk">Pripojiť sa</a>';
const DESIGNED = '<table bgcolor="#1a73e8"><tr><td style="color:#fff">Novinky</td></tr></table>';

const showTheme = (theme: string): void => {
  document.documentElement.dataset.theme = theme;
};

const frame = (): HTMLIFrameElement => screen.getByTitle('Mail');

describe('mail frame theme', () => {
  afterEach(() => {
    cleanup();
    document.head.replaceChildren();
    delete document.documentElement.dataset.theme;
  });

  const renderFrame = (html: string) => {
    const style = document.createElement('style');
    style.textContent = THEMES;
    document.head.append(style);
    showTheme('dark');
    render(<HtmlMailFrame html={html} title="Mail" />);
  };

  it('shows a plain mail in the dark app palette', () => {
    renderFrame(PLAIN);

    expect(frame().dataset).toMatchObject({ kind: 'plain', scheme: 'dark' });
    expect(frame().srcdoc).toContain(
      'html:root:root{color-scheme:dark!important}html{margin:0;padding:0;background:#101319;',
    );
    expect(frame().srcdoc).toContain('color:#f1f3f8;');
    expect(frame().srcdoc).not.toContain('#242424');
  });

  it('keeps a designed mail on the light paper in the dark theme', () => {
    renderFrame(DESIGNED);

    expect(frame().dataset).toMatchObject({ kind: 'designed', scheme: 'light' });
    expect(frame().srcdoc).toContain(
      'html:root:root{color-scheme:light!important}html{margin:0;padding:0;background:#f3f4f6;',
    );
  });

  it('repaints a plain mail when the app theme changes', async () => {
    renderFrame(PLAIN);

    await act(async () => {
      showTheme('light');
      await Promise.resolve();
    });

    expect(frame().dataset.scheme).toBe('light');
    expect(frame().srcdoc).toContain('background:#fcfcfd;');
  });
});
