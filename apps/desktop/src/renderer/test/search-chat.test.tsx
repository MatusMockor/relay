// @vitest-environment jsdom
import { MailClientError } from '@relay/client';
import { createDemoChatClient, demoChatIds } from '@relay/client/demo';
import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CHAT_LIMITED_NOTE,
  CHAT_OFFLINE_NOTE,
} from '../src/features/search/chat/chat-search-problems';
import { MAIL_FILTERS_NOTE } from '../src/features/search/SearchFound';
import { chatConversationFolder, chatWorkspaceFolder, INBOX, UNIFIED } from '../src/state/folders';
import { useUiStore } from '../src/state/ui-store';
import {
  answerAfter,
  askSlack,
  chatPalette,
  chosenPlace,
  notes,
  openChatSearch,
  places,
  pressInSearch,
  rowsIn,
  searchableChat,
  searchFor,
  wait,
} from './support/chat-search';
import { resetMessenger } from './support/messenger';
import { advance, setOnline } from './support/search-palette';

const OLDER = 'Ďalšie správy v Slacku';
const GENERAL = chatConversationFolder(demoChatIds.general);
const ACME = chatWorkspaceFolder(demoChatIds.acme);

describe('searching Slack messages', () => {
  beforeEach(resetMessenger);
  afterEach(() => {
    vi.useRealTimers();
    setOnline(true);
    resetMessenger();
  });

  it('finds mail and Slack together in all messages, with the source of every message', async () => {
    const { client } = searchableChat();
    await openChatSearch(client, UNIFIED);
    expect(places()).toEqual(['Pošta aj Slack', 'Pošta']);

    await searchFor('FAKTURU');
    expect(rowsIn('Maily').length).toBeGreaterThan(0);
    const [row] = rowsIn('Slack');
    expect(row).toContain('Katka Malíková');
    expect(row).toContain('Štúdio Severka');
    expect(row).toContain('Pošleš mi prosím faktúru za november?');
    const slack = within(chatPalette()).getByRole('group', { name: 'Slack' });
    expect([...slack.querySelectorAll('mark')].map((mark) => mark.textContent)).toEqual([
      'faktúru',
    ]);
  });

  it('shows stored messages at once and adds only new ones from Slack', async () => {
    const { client, requests } = searchableChat({
      isStored: ({ text }) => text.startsWith('Testy košíka'),
      provider: answerAfter(() => 200),
    });
    await openChatSearch(client, ACME);
    await searchFor('kosik');
    expect(rowsIn('Slack')).toHaveLength(1);
    expect(rowsIn(OLDER)).toEqual([]);
    expect(requests.every(({ source }) => source === 'stored')).toBe(true);

    await askSlack();
    const older = within(chatPalette()).getByRole('group', { name: OLDER });
    expect(older.getAttribute('aria-busy')).toBe('true');
    await wait(200);
    expect(older.getAttribute('aria-busy')).toBe('false');
    expect(rowsIn('Slack')).toHaveLength(1);
    expect(rowsIn(OLDER)).toHaveLength(1);
    expect(rowsIn(OLDER)[0]).toContain('Zákazník schválil nový košík');
  });

  it('never lets the answer to an older question replace a newer one', async () => {
    const { client } = searchableChat({
      isStored: () => false,
      provider: answerAfter(({ query }) => (query === 'migraciu' ? 3_000 : 100)),
    });
    await openChatSearch(client, ACME);
    await searchFor('migraciu');
    await askSlack();
    await searchFor('torticka');
    await askSlack();
    await wait(100);
    expect(rowsIn(OLDER).join()).toContain('tortička');

    await wait(5_000);
    expect(rowsIn(OLDER)).toHaveLength(1);
    expect(rowsIn(OLDER).join()).toContain('tortička');
  });

  it('starts in the open conversation and widens to the workspace and to everything', async () => {
    const { client, requests } = searchableChat();
    await openChatSearch(client, GENERAL);
    expect(places()).toEqual(['#vseobecne', 'Acme Digital', 'Pošta aj Slack']);
    await searchFor('faktúru');
    await askSlack();
    expect(rowsIn('Slack')).toEqual([]);
    expect(requests.every((input) => input.conversationId === demoChatIds.general)).toBe(true);

    await pressInSearch('Enter');
    expect(chosenPlace()).toBe('Acme Digital');
    expect(rowsIn('Slack')).toEqual([]);

    await pressInSearch('Enter');
    expect(chosenPlace()).toBe('Pošta aj Slack');
    expect(rowsIn('Slack').join()).toContain('Katka Malíková');
    expect(rowsIn('Maily').length).toBeGreaterThan(0);
  });

  it('searches only the workspace whose list is open', async () => {
    const { client } = searchableChat();
    await openChatSearch(client, ACME);
    expect(chosenPlace()).toBe('Acme Digital');
    await searchFor('na');
    await askSlack();
    expect(rowsIn('Slack').length).toBeGreaterThan(1);
    expect(rowsIn('Slack').some((row) => row.includes('Štúdio Severka'))).toBe(false);
  });

  it('opens the chosen message with the keyboard', async () => {
    const { client } = searchableChat();
    await openChatSearch(client, ACME);
    await searchFor('tortička');
    await pressInSearch('Enter');
    vi.useRealTimers();

    expect(screen.queryByRole('dialog', { name: /^Hľadať / })).toBeNull();
    expect(useUiStore.getState().openConversationId).toBe(demoChatIds.random);
    const text = await screen.findByText('V kuchynke je tortička, kto príde skôr, ten si dá.', {
      selector: '.cm.marked *',
    });
    expect(text.closest('article')).toBe(document.activeElement);
  });

  it('says that nothing was found', async () => {
    const { client } = searchableChat();
    await openChatSearch(client, ACME);
    await searchFor('neexistuje');
    await askSlack();
    expect(chatPalette().textContent).toContain('V uložených správach nič pre „neexistuje“.');
    expect(rowsIn(OLDER)).toEqual([]);
  });

  it('keeps to stored messages while the device is offline', async () => {
    const { client, requests } = searchableChat();
    await openChatSearch(client, ACME);
    setOnline(false);
    await searchFor('migráciu');
    await askSlack();
    expect(rowsIn('Slack')).toHaveLength(1);
    expect(notes()).toEqual([CHAT_OFFLINE_NOTE]);
    expect(requests.some(({ source }) => source === 'provider')).toBe(false);
  });

  it('says when Slack limits searching and asks again on request', async () => {
    let limited = true;
    const { client } = searchableChat({
      isStored: () => false,
      provider: (hits) =>
        limited
          ? Promise.reject(new MailClientError({ code: 'rate_limited', message: 'limit' }))
          : Promise.resolve(hits),
    });
    await openChatSearch(client, ACME);
    await searchFor('migráciu');
    await askSlack();
    expect(notes().join()).toContain(CHAT_LIMITED_NOTE);

    limited = false;
    fireEvent.click(within(chatPalette()).getByRole('button', { name: 'Skúsiť znova' }));
    await advance(0);
    expect(notes()).toEqual([]);
    expect(rowsIn(OLDER)).toHaveLength(1);
  });

  it('leaves Slack out when a filter only mail knows is on', async () => {
    const { client } = searchableChat();
    await openChatSearch(client, UNIFIED);
    await searchFor('faktúru');
    expect(rowsIn('Slack')).toHaveLength(1);
    fireEvent.click(within(chatPalette()).getByRole('button', { name: 'Neprečítané' }));
    await advance(0);
    expect(rowsIn('Slack')).toEqual([]);
    expect(chatPalette().textContent).toContain(MAIL_FILTERS_NOTE);
  });

  it('offers no places without a connected workspace', async () => {
    const demo = createDemoChatClient({ connected: false });
    const { client, requests } = searchableChat({ demo });
    await openChatSearch(client, INBOX);
    await searchFor('faktúru');
    await askSlack();
    expect(places()).toEqual([]);
    expect(screen.getByRole('dialog', { name: 'Hľadať v pošte' })).toBeDefined();
    expect(requests).toEqual([]);
  });
});
