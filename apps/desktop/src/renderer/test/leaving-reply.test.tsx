// @vitest-environment jsdom
import type { MailClient } from '@relay/client';
import { createDemoMailClient, demoChatIds, demoIds } from '@relay/client/demo';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openThread } from '../src/features/mail/navigation';
import { showConversation } from '../src/features/mail/show-conversation';
import { AGENTS, NEXT } from '../src/state/folders';
import { useUiStore } from '../src/state/ui-store';
import { demoClient, openThreadBySubject, press, settle } from './features-support';
import { choose, rightClick } from './support/folder-menu';
import { notifyingPlatform } from './support/notifying-platform';
import { renderApp, resetStores } from './support/render-app';
import { openHubPalette, pressEnter } from './support/search-hub';
import { renderSources } from './support/source-app';

const SUBJECT = 'Obed v piatok?';
const TEXT = 'Ahoj, v piatok o 12:00 idem.';
const OTHER = demoIds.thread('fl-dph');

const ui = () => useUiStore.getState();

const replyField = () => screen.findByRole<HTMLTextAreaElement>('textbox', { name: 'Odpoveď' });

const typeReply = async (): Promise<HTMLTextAreaElement> => {
  await openThreadBySubject(SUBJECT);
  press('r', {}, document.body);
  const area = await replyField();
  fireEvent.change(area, { target: { value: TEXT } });
  return area;
};

const savedReplies = async (client: MailClient): Promise<number> =>
  (await client.listDrafts()).filter(({ body }) => body === TEXT).length;

const expectKept = async (client: MailClient): Promise<void> => {
  await waitFor(async () => {
    expect(await savedReplies(client)).toBe(1);
  });
  expect(ui().reply).toBeNull();
  expect(await screen.findByText('Koncept uložený')).toBeDefined();
};

const sourceRow = (name: RegExp) =>
  within(screen.getByRole('navigation', { name: 'Zdroje' })).findByRole('button', { name });

const digit = (value: number, init: KeyboardEventInit) => (area: Element) => {
  press(String(value), { code: `Digit${String(value)}`, ...init }, area);
};

const run = (leave: () => void) => () => {
  act(leave);
};

const runCommand = (query: string) => async (): Promise<void> => {
  pressEnter(await openHubPalette(query));
};

const clickSource = async (): Promise<void> => {
  fireEvent.click(await sourceRow(/^Na rade/));
};

const hideMail = async (): Promise<void> => {
  rightClick(await sourceRow(/^Pošta/));
  await choose('Skryť zdroj');
};

const historyBack = (): void => {
  fireEvent.mouseUp(window, { button: 3 });
};

type Leave = (area: Element) => void | Promise<void>;

const WAYS: readonly (readonly [string, Leave])[] = [
  ['a click in the left panel', clickSource],
  ['the command palette', runCommand('Na rade')],
  ['the key of another source', digit(1, { ctrlKey: true, altKey: true })],
  ['the key of another account', digit(2, { ctrlKey: true })],
  ['the history', historyBack],
  ['hiding mail', hideMail],
  ['a reply to everyone', runCommand('Odpovedať všetkým')],
  [
    'another mail',
    run(() => {
      openThread(OTHER);
    }),
  ],
  [
    'a Slack message',
    run(() => {
      showConversation(demoChatIds.general);
    }),
  ],
];

describe('leaving an open reply', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it.each(WAYS)('keeps the text as a draft after %s', async (_name, leave) => {
    const client = demoClient();
    await renderSources({ demo: () => client });
    const area = await typeReply();

    await leave(area);

    await expectKept(client);
  });

  it('keeps the text when a notification opens another mail', async () => {
    const client = demoClient();
    const { platform, click } = notifyingPlatform();
    renderApp({ platform, demo: () => client });
    await typeReply();

    click(OTHER);

    await expectKept(client);
    expect(ui().openThreadId).toBe(OTHER);
  });

  it('returns to the reply when the draft could not be saved', async () => {
    const client = createDemoMailClient({
      aiStepMs: 0,
      draftWrites: () => Promise.reject(new Error('server neodpovedá')),
    });
    await renderSources({ demo: () => client });
    await typeReply();
    const written = ui().openThreadId;

    act(() => {
      openThread(OTHER);
    });
    await settle();

    expect((await replyField()).value).toBe(TEXT);
    expect(ui().openThreadId).toBe(written);
    expect(screen.getByText('Odpoveď sa nepodarilo uložiť: server neodpovedá')).toBeDefined();
  });

  it('does not save a reply that was just sent', async () => {
    const client = demoClient();
    await renderSources({ demo: () => client });
    await typeReply();
    fireEvent.click(screen.getByRole('button', { name: 'Odoslať' }));
    await settle();

    expect(ui().reply).toBeNull();
    expect(screen.queryByText('Koncept uložený')).toBeNull();
    expect(await savedReplies(client)).toBe(0);
  });

  it('types characters written with Option instead of opening a panel', async () => {
    await renderSources();
    const area = await typeReply();
    const { rightTab } = ui();

    expect(press('™', { code: 'Digit2', altKey: true }, area)).toBe(true);
    expect(ui().rightTab).toBe(rightTab);
    expect(ui().folder).not.toEqual(AGENTS);
    expect(ui().folder).not.toEqual(NEXT);

    expect(press('™', { code: 'Digit2', altKey: true }, document.body)).toBe(false);
    expect(ui().rightTab).toBe('ai');
  });
});
