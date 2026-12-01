import { hasRemoteImages, MAIL_FRAME_SANDBOX } from '@relay/client/mail-html';
import { demoIds } from '@relay/client/demo';
import type { MailClient } from '@relay/client';
import type { Message, ThreadDetail } from '@relay/shared';
import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { closeThread, layer, openThread, renderThread } from './support/thread-screen';
import { tap } from './support/mail-list';

const NEWSLETTER = demoIds.thread('o-newsletter');
const BANNER = 'https://frontend-tyzdennik.sk/banner-212.png';
const NOTICE = 'Obrázky z internetu sú zablokované, aby odosielateľ nevidel, že si mail otvoril.';

const frame = (): HTMLIFrameElement => {
  const found = layer().querySelector('iframe');
  expect(found).not.toBeNull();
  return found ?? document.createElement('iframe');
};

const frameDocument = (): Document =>
  new DOMParser().parseFromString(frame().getAttribute('srcdoc') ?? '', 'text/html');

const csp = (): string[] =>
  (
    frameDocument()
      .querySelector('meta[http-equiv="Content-Security-Policy"]')
      ?.getAttribute('content') ?? ''
  ).split('; ');

const sources = (): string[] =>
  [...frameDocument().images].map((image) => image.getAttribute('src') ?? '');

const withBody =
  (change: (message: Message) => Partial<Message>) =>
  (client: MailClient): MailClient => ({
    ...client,
    getThread: async (id): Promise<ThreadDetail> => {
      const detail = await client.getThread(id);
      return {
        ...detail,
        messages: detail.messages.map((message) => ({ ...message, ...change(message) })),
      };
    },
  });

describe('HTML mail', () => {
  it('blocks remote images until the reader allows them', async () => {
    const { detail } = await renderThread(NEWSLETTER);
    const html = detail.messages.at(-1)?.htmlBody ?? '';
    expect(detail.thread.subject).toBe('Č. 212: CSS anchor positioning v praxi');
    expect(html).toContain(BANNER);
    expect(hasRemoteImages(html)).toBe(true);

    expect(csp()).toContain('img-src data: cid:');
    expect(csp().join(' ')).not.toContain('https:');
    expect(sources()).toHaveLength(1);
    expect(sources()).not.toContain(BANNER);
    expect(frame().getAttribute('srcdoc')).not.toContain(BANNER);
    expect(within(layer()).getByText(NOTICE)).toBeDefined();

    const shown = frame();
    tap('Zobraziť obrázky');
    expect(frame()).toBe(shown);
    expect(csp()).toContain('img-src data: cid: https: http:');
    expect(sources()).toEqual([BANNER]);
    expect(screen.queryByText(NOTICE)).toBeNull();
    expect(document.activeElement).toBe(shown);

    closeThread();
    openThread(NEWSLETTER);
    await within(layer()).findByRole('heading');
    expect(sources()).not.toContain(BANNER);
    expect(within(layer()).getByText(NOTICE)).toBeDefined();
  });

  it('keeps iOS from enlarging the text, before and after consent', async () => {
    const htmlBody = '<style>html{color:red}</style><p>Ahoj</p><img src="https://relay.sk/a.png">';
    await renderThread(NEWSLETTER, { wrap: withBody(() => ({ htmlBody })) });
    const headRules = () =>
      [...frameDocument().head.querySelectorAll('style')].map(({ textContent }) => textContent);
    const rule = 'html{-webkit-text-size-adjust:100%!important;text-size-adjust:100%!important}';
    expect(headRules()).toContain(rule);
    expect(sources()).not.toContain('https://relay.sk/a.png');
    tap('Zobraziť obrázky');
    expect(sources()).toEqual(['https://relay.sk/a.png']);
    expect(headRules()).toContain(rule);
  });

  it('asks again for every message', async () => {
    const htmlBody = '<p>Ahoj</p><img src="https://relay.sk/a.png">';
    const { detail } = await renderThread(demoIds.thread('c-mr412'), {
      wrap: withBody(() => ({ htmlBody })),
    });
    expect(detail.messages.length).toBeGreaterThan(1);
    tap('Zobraziť obrázky');
    expect(screen.queryByText(NOTICE)).toBeNull();
    const older = layer().querySelector<HTMLElement>('article > button') ?? document.body;
    fireEvent.click(older);
    expect(screen.getAllByText(NOTICE)).toHaveLength(1);
    expect(
      [...layer().querySelectorAll('iframe')].map(({ srcdoc }) => srcdoc.includes('https:')),
    ).toEqual([false, true]);
  });

  it('never contains or allows a script', async () => {
    const htmlBody = '<p>Ahoj</p><script>window.zle = 1</script><ScRiPt src="//zle.sk"></sCrIpT>';
    await renderThread(NEWSLETTER, { wrap: withBody(() => ({ htmlBody })) });
    expect(frameDocument().querySelector('script')).toBeNull();
    expect(csp()).toContain("script-src 'none'");
    expect(frameDocument().body.textContent).toBe('Ahoj');
    expect(screen.queryByText(NOTICE)).toBeNull();
  });

  it('isolates the frame and opens links in a new window', async () => {
    const { detail } = await renderThread(NEWSLETTER);
    const sandbox = frame().getAttribute('sandbox') ?? '';
    expect(sandbox).toBe(MAIL_FRAME_SANDBOX);
    expect(sandbox).not.toContain('allow-scripts');
    expect(sandbox).not.toContain('allow-top-navigation');
    expect(frame().getAttribute('srcdoc')).toContain('<base target="_blank">');
    expect(frame().getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(frame().title).toBe(`Obsah správy: ${detail.thread.subject}`);
    const links = [...frameDocument().links];
    expect(links.map(({ href, target, rel }) => ({ href, target, rel }))).toEqual([
      {
        href: 'https://frontend-tyzdennik.sk/212',
        target: '_blank',
        rel: 'noopener noreferrer',
      },
    ]);
  });

  it('rewrites dangerous links before it builds the document', async () => {
    const htmlBody = '<a href="tel:112" target="_self">Zavolať</a><a href="#a">Nižšie</a>';
    await renderThread(NEWSLETTER, { wrap: withBody(() => ({ htmlBody })) });
    expect(frameDocument().links).toHaveLength(0);
    expect(frameDocument().body.textContent).toBe('ZavolaťNižšie');
    expect(frameDocument().querySelectorAll('[target]')).toHaveLength(1);
  });
});

describe('plain text mail', () => {
  const renderText = (textBody: string) =>
    renderThread(NEWSLETTER, { wrap: withBody(() => ({ htmlBody: null, textBody })) });

  it('opens an https link through the platform', async () => {
    const { platform } = await renderText('Pozri (https://relay.sk/a?b=1).\njavascript:alert(1)');
    const link = within(layer()).getByRole('link');
    expect(link.tagName).toBe('A');
    expect(link.textContent).toBe('https://relay.sk/a?b=1');
    expect(link.getAttribute('href')).toBe('https://relay.sk/a?b=1');
    expect(fireEvent.click(link)).toBe(false);
    expect(platform.opened).toEqual(['https://relay.sk/a?b=1']);
    expect(within(layer()).getAllByRole('link')).toHaveLength(1);
    expect(layer().querySelector('.m-text')?.textContent).toBe(
      'Pozri (https://relay.sk/a?b=1).javascript:alert(1)',
    );
  });

  it('hides quoted text behind a button', async () => {
    const { platform } = await renderText('Odpoveď\n\n> Pôvodný https://relay.sk/q\n>> Starší');
    const toggle = screen.getByRole('button', { name: 'Zobraziť citovaný text' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(layer().querySelector('blockquote')).toBeNull();
    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: 'Skryť citovaný text' })).toBe(toggle);
    expect(layer().querySelector('blockquote')?.textContent).toBe(
      'Pôvodný https://relay.sk/qStarší',
    );
    fireEvent.click(within(layer()).getByRole('link'));
    expect(platform.opened).toEqual(['https://relay.sk/q']);
  });

  it('shows a mail that is only a quote', async () => {
    await renderText('> Pôvodný text');
    expect(layer().querySelector('blockquote')?.textContent).toBe('Pôvodný text');
    expect(screen.queryByRole('button', { name: /citovaný text/ })).toBeNull();
  });
});
