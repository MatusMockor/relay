import { demoIds } from '@relay/client/demo';
import { act } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { withBody } from './support/thread-body';
import { layer, renderThread } from './support/thread-screen';

const NEWSLETTER = demoIds.thread('o-newsletter');

const THEMES = [
  "[data-theme='dark']{--panel:#101319;--fg2:#c4c8d3;--accent:#8ea2ff;--muted:#9096a6;--line:#252b39}",
  "[data-theme='light']{--panel:#fcfcfd;--fg2:#353944;--accent:#3651d9;--muted:#5b6170;--line:#dadde4}",
].join('');

const PLAIN =
  '<p style="color:#242424">Pozvánka na poradu</p><a href="https://relay.sk">Pripojiť sa</a>';
const DESIGNED = '<table bgcolor="#1a73e8"><tr><td style="color:#fff">Novinky</td></tr></table>';

const frame = (): HTMLIFrameElement => {
  const found = layer().querySelector('iframe');
  expect(found).not.toBeNull();
  return found ?? document.createElement('iframe');
};

const renderMail = async (htmlBody: string): Promise<void> => {
  const style = document.createElement('style');
  style.textContent = THEMES;
  document.head.append(style);
  document.documentElement.dataset.theme = 'dark';
  await renderThread(NEWSLETTER, { wrap: withBody(() => ({ htmlBody })) });
};

describe('HTML mail theme', () => {
  afterEach(() => {
    document.head.querySelectorAll('style').forEach((style) => {
      style.remove();
    });
    delete document.documentElement.dataset.theme;
  });

  it('shows a plain mail in the app palette', async () => {
    await renderMail(PLAIN);

    expect(frame().dataset).toMatchObject({ kind: 'plain', scheme: 'dark' });
    expect(frame().srcdoc).toContain(
      'html:root:root{color-scheme:dark!important}html{margin:0;padding:0;background:#101319;',
    );
    expect(frame().srcdoc).toContain('color:#c4c8d3;');
    expect(frame().srcdoc).not.toContain('#242424');
  });

  it('keeps a designed mail on the light paper', async () => {
    await renderMail(DESIGNED);

    expect(frame().dataset).toMatchObject({ kind: 'designed', scheme: 'light' });
    expect(frame().srcdoc).toContain('background:#f3f4f6;');
  });

  it('follows a theme change', async () => {
    await renderMail(PLAIN);

    await act(async () => {
      document.documentElement.dataset.theme = 'light';
      await Promise.resolve();
    });

    expect(frame().dataset.scheme).toBe('light');
    expect(frame().srcdoc).toContain('background:#fcfcfd;');
  });
});
