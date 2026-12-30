// @vitest-environment jsdom
import type { MailClient } from '@relay/client';
import { createDemoMailClient, type DemoMailClientOptions } from '@relay/client/demo';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openThread, selectFolder } from '../src/features/mail/navigation';
import { AGENTS, NEXT } from '../src/state/folders';
import { useUiStore } from '../src/state/ui-store';
import { gate, press, settle } from './features-support';
import { choose, rightClick } from './support/folder-menu';
import { renderNext, resetNext } from './support/render-next';
import { renderApp } from './support/render-app';

const SUBJECT = 'Code review: refaktor platobnej brány';
const SUGGESTED = 'pozriem to do obeda';
const TEXT = 'Rozpísaná odpoveď';

const ui = () => useUiStore.getState();

const refuse = () => Promise.reject(new Error('server neodpovedá'));

const clientWith = (options: DemoMailClientOptions = {}): MailClient =>
  createDemoMailClient({ aiStepMs: 0, ...options });

const field = () => screen.findByRole<HTMLTextAreaElement>('textbox', { name: 'Odpoveď' });

const openMail = async (mail: MailClient): Promise<void> => {
  await screen.findByRole('region', { name: 'Na rade' });
  const { items } = await mail.listThreads({ view: 'inbox', q: 'Code review' });
  const found = items.find(({ subject }) => subject === SUBJECT);
  expect(found).toBeDefined();
  act(() => {
    if (found !== undefined) {
      openThread(found.id);
    }
  });
  await screen.findByRole('heading', { level: 1, name: SUBJECT });
  await screen.findByText('Pozriem do obeda');
};

const typeReply = async (): Promise<void> => {
  press('r', {}, document.body);
  fireEvent.change(await field(), { target: { value: TEXT } });
};

const bodies = async (mail: MailClient): Promise<string[]> =>
  (await mail.listDrafts()).map(({ body }) => body);

const hideMail = async (): Promise<void> => {
  rightClick(await screen.findByRole('button', { name: /^Pošta/ }));
  await choose('Skryť zdroj');
};

describe('text written in a reply', () => {
  beforeEach(resetNext);
  afterEach(resetNext);

  it('is not replaced by the key of a suggestion', async () => {
    const mail = clientWith();
    renderNext({ mail });
    await openMail(mail);
    await typeReply();
    (await field()).blur();

    press('1', { code: 'Digit1' }, document.body);
    await settle();

    expect((await field()).value).toBe(TEXT);
  });

  it('stays in its draft when a suggestion starts another reply', async () => {
    const mail = clientWith();
    renderNext({ mail });
    await openMail(mail);
    const threadId = ui().openThreadId;
    await typeReply();
    act(() => {
      selectFolder(NEXT);
    });
    await screen.findByText('Koncept uložený');
    act(() => {
      if (threadId !== null) {
        openThread(threadId);
      }
    });
    await screen.findByRole('heading', { level: 1, name: SUBJECT });
    await settle();

    press('1', { code: 'Digit1' }, document.body);
    expect((await field()).value).toContain(SUGGESTED);
    act(() => {
      selectFolder(NEXT);
    });

    await waitFor(async () => {
      expect((await bodies(mail)).some((body) => body.includes(SUGGESTED))).toBe(true);
    });
    expect(await bodies(mail)).toContain(TEXT);
  });

  it('is saved on leaving when the accounts could not be loaded', async () => {
    const mail = clientWith({ accountReads: refuse });
    renderNext({ mail });
    await openMail(mail);
    await typeReply();

    act(() => {
      selectFolder(AGENTS);
    });

    await waitFor(async () => {
      expect(await bodies(mail)).toContain(TEXT);
    });
    const saved = (await mail.listDrafts()).find(({ body }) => body === TEXT);
    expect(saved?.to).toEqual([]);
  });

  it('says why it cannot be sent when the accounts could not be loaded', async () => {
    const mail = clientWith({ accountReads: refuse });
    renderNext({ mail });
    await openMail(mail);
    await typeReply();

    fireEvent.click(screen.getByRole('button', { name: 'Odoslať' }));

    expect(await screen.findByText(/^Účty sa nepodarilo načítať/)).toBeDefined();
    expect((await field()).value).toBe(TEXT);
  });

  it.each([
    ['Na rade', NEXT],
    ['Agenti', AGENTS],
  ])('is saved and the mail closes when mail is hidden over %s', async (_name, folder) => {
    const mail = clientWith();
    renderNext({ mail });
    await openMail(mail);
    act(() => {
      useUiStore.setState({ folder });
    });
    await typeReply();

    await hideMail();

    await waitFor(() => {
      expect(ui()).toMatchObject({ folder, openThreadId: null, reply: null });
    });
    await waitFor(async () => {
      expect(await bodies(mail)).toContain(TEXT);
    });
  });

  it('stays open with a message when mail is hidden and saving fails', async () => {
    const mail = clientWith({ draftWrites: refuse });
    renderNext({ mail });
    await openMail(mail);
    await typeReply();

    await hideMail();

    expect(
      await screen.findByText('Odpoveď sa nepodarilo uložiť: server neodpovedá'),
    ).toBeDefined();
    expect((await field()).value).toBe(TEXT);
  });

  it('stops signing out when it can be kept nowhere', async () => {
    const mail = clientWith({ draftWrites: refuse });
    const { session } = renderApp({ demo: () => mail, folder: NEXT });
    await openMail(mail);
    await typeReply();

    await act(() =>
      expect(session.logout()).rejects.toThrow('rozpísanú odpoveď sa nepodarilo uložiť'),
    );

    expect((await field()).value).toBe(TEXT);
  });

  it('is reported in the next session when it can be kept nowhere', async () => {
    const writing = gate();
    const mail = clientWith({ draftWrites: () => writing.wait().then(refuse) });
    const clients = [mail, clientWith()];
    const { session } = renderApp({ demo: () => clients.shift() ?? mail, folder: NEXT });
    await openMail(mail);
    await typeReply();
    act(() => {
      session.goTo('auth');
    });
    await act(() => session.continueOffline());
    act(() => {
      session.finishOnboarding();
    });
    await screen.findByRole('region', { name: 'Na rade' });

    writing.open();

    expect(
      await screen.findByText('Rozpísanú odpoveď sa pri ukončení relácie nepodarilo uložiť'),
    ).toBeDefined();
    expect(ui().reply).toBeNull();
  });
});
