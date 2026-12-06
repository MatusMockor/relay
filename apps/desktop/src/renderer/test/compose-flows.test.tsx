// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDemoMailClient } from '@relay/client/demo';
import { deliverQueuedSends, openComposer } from './support/composer';
import { renderApp, resetStores } from './support/render-app';

const key = (
  value: string,
  init: KeyboardEventInit = {},
  target: Element = document.activeElement ?? document.body,
) => {
  act(() => {
    fireEvent.keyDown(target, { key: value, ...init });
  });
};

const openThreadBySubject = async (subject: string) => {
  const list = await screen.findByRole('listbox', { name: 'Konverzácie' });
  const row = within(list)
    .getAllByRole('option')
    .find((item) => item.textContent.includes(subject));
  expect(row).toBeDefined();
  act(() => {
    fireEvent.click(row ?? document.body);
  });
  return screen.findByRole('heading', { level: 1, name: subject });
};

const fillRecipient = (dialog: HTMLElement, address: string) => {
  const to = within(dialog).getByRole('textbox', { name: 'Komu' });
  act(() => {
    fireEvent.change(to, { target: { value: `${address}, ` } });
  });
};

describe('composing', () => {
  beforeEach(() => {
    resetStores();
  });
  afterEach(() => {
    resetStores();
  });

  it('sends a new message right away and shows it in Odoslané', async () => {
    renderApp();
    await screen.findByRole('listbox', { name: 'Konverzácie' });
    const dialog = openComposer();
    const to = within(dialog).getByRole('textbox', { name: 'Komu' });
    act(() => {
      fireEvent.focus(to);
      fireEvent.change(to, { target: { value: 'ondrej@example.sk' } });
    });
    expect(within(dialog).getByText('nový kontakt')).toBeDefined();
    key('Enter', {}, to);
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Predmet' }), {
      target: { value: 'Výlet do Tatier' },
    });
    const body = within(dialog).getByRole('textbox', { name: 'Text správy' });
    fireEvent.change(body, { target: { value: 'Ahoj Ondro, ideme v sobotu?' } });
    key('Enter', { ctrlKey: true }, body);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.queryByRole('dialog', { name: 'Nová správa' })).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('Odosiela sa ondrej@example.sk');
    await new Promise((resolve) => setTimeout(resolve, 80));
    key('g');
    key('t');
    expect(await screen.findByText('Výlet do Tatier')).toBeDefined();
  });

  it('sends a reply right away and restores it on undo', async () => {
    renderApp();
    await openThreadBySubject('Obed v piatok?');
    key('r');
    const area = await screen.findByRole('textbox', { name: 'Odpoveď' });
    expect((area as HTMLTextAreaElement).value).toBe('Ahoj Tomáš, idem, len prídem o 12:15.');
    fireEvent.change(area, { target: { value: 'Ahoj Tomáš, idem.' } });
    key('Enter', { ctrlKey: true }, area);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('Odosiela sa z meno@efabrica.sk');
    expect(screen.queryByRole('textbox', { name: 'Odpoveď' })).toBeNull();
    key('z');
    const restored = await screen.findByRole('textbox', { name: 'Odpoveď' });
    expect((restored as HTMLTextAreaElement).value).toBe('Ahoj Tomáš, idem.');
  });

  it('sends a new message with an empty body', async () => {
    const client = createDemoMailClient();
    renderApp({ demo: () => client });
    await screen.findByRole('listbox', { name: 'Konverzácie' });
    const dialog = openComposer();
    fillRecipient(dialog, 'ondrej@example.sk');
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Predmet' }), {
      target: { value: 'Len predmet' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /^Odoslať/ }));
    expect(screen.queryByRole('dialog', { name: 'Nová správa' })).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('Odosiela sa ondrej@example.sk');
    await deliverQueuedSends();
    const sent = await client.listThreads({ view: 'sent' });
    expect(sent.items.map((item) => item.subject)).toContain('Len predmet');
  });

  it('refuses to send a new message without a subject', async () => {
    const client = createDemoMailClient();
    renderApp({ demo: () => client });
    await screen.findByRole('listbox', { name: 'Konverzácie' });
    const before = await client.listThreads({ view: 'sent' });
    const dialog = openComposer();
    fillRecipient(dialog, 'ondrej@example.sk');
    const body = within(dialog).getByRole('textbox', { name: 'Text správy' });
    fireEvent.change(body, { target: { value: 'Ahoj Ondro' } });
    key('Enter', { ctrlKey: true }, body);
    expect(screen.getByRole('status').textContent).toContain('Doplň predmet správy');
    expect(screen.getByRole('dialog', { name: 'Nová správa' })).toBe(dialog);
    await deliverQueuedSends();
    const after = await client.listThreads({ view: 'sent' });
    expect(after.items.map((item) => item.id)).toEqual(before.items.map((item) => item.id));
  });

  it('refuses a scheduled send when the subject was cleared after opening the picker', async () => {
    const client = createDemoMailClient();
    renderApp({ demo: () => client });
    await screen.findByRole('listbox', { name: 'Konverzácie' });
    const before = await client.listThreads({ view: 'sent' });
    const dialog = openComposer();
    fillRecipient(dialog, 'ondrej@example.sk');
    const subject = within(dialog).getByRole('textbox', { name: 'Predmet' });
    fireEvent.change(subject, { target: { value: 'Porada' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /Naplánovať odoslanie/ }));
    const picker = screen.getByRole('dialog', { name: 'Naplánovať odoslanie' });
    const preset = within(picker).getAllByRole('button')[0];
    expect(preset).toBeDefined();
    fireEvent.change(subject, { target: { value: '' } });
    fireEvent.click(preset ?? document.body);
    expect(screen.getByRole('status').textContent).toContain('Doplň predmet správy');
    expect(screen.getByRole('dialog', { name: 'Nová správa' })).toBe(dialog);
    await deliverQueuedSends();
    const after = await client.listThreads({ view: 'sent' });
    expect(after.items.map((item) => item.id)).toEqual(before.items.map((item) => item.id));
  });

  it('persists checklist ticks and prefills a reply from an AI suggestion', async () => {
    const client = createDemoMailClient({ aiStepMs: 0 });
    renderApp({ demo: () => client });
    await openThreadBySubject('Code review: refaktor platobnej brány');
    expect(screen.getByRole('region', { name: 'Zhrnutie' })).toBeDefined();
    const check = screen.getByRole('button', { name: /Pozrieť MR !412/ });
    fireEvent.click(check);
    await waitFor(() => {
      expect(check.getAttribute('aria-pressed')).toBe('true');
    });
    const page = await client.listThreads({ view: 'inbox', q: 'Code review' });
    const reviewId = page.items.find((item) => item.subject.startsWith('Code review'))?.id;
    expect(reviewId).toBeDefined();
    const detail = reviewId === undefined ? null : await client.getThread(reviewId);
    expect(detail?.checklist.find((item) => item.text.includes('MR !412'))?.done).toBe(true);
    key('1');
    const area = await screen.findByRole('textbox', { name: 'Odpoveď' });
    expect((area as HTMLTextAreaElement).value).toContain('pozriem to do obeda');
  });

  it('renders HTML mail in a sandboxed iframe with remote images blocked', async () => {
    renderApp();
    await screen.findByRole('listbox', { name: 'Konverzácie' });
    key('g');
    key('o');
    await openThreadBySubject('Č. 212: CSS anchor positioning v praxi');
    const frame = screen.getByTitle<HTMLIFrameElement>(/Obsah správy/);
    expect(frame.getAttribute('sandbox')).toBe(
      'allow-same-origin allow-popups allow-popups-to-escape-sandbox',
    );
    expect(frame.getAttribute('srcdoc')).toContain('img-src data: cid:;');
    fireEvent.click(screen.getByRole('button', { name: 'Zobraziť obrázky' }));
    await waitFor(() => {
      expect(frame.getAttribute('srcdoc')).toContain('img-src data: cid: https: http:');
    });
  });
});
