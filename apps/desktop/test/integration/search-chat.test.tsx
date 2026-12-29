// @vitest-environment jsdom
import './support/node-network-globals';
import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  CHAT_INCOMPLETE_NOTE,
  CHAT_LIMITED_NOTE,
  CHAT_OFFLINE_NOTE,
} from '../../src/renderer/src/features/search/chat/chat-search-problems';
import { MAIL_FILTERS_NOTE } from '../../src/renderer/src/features/search/SearchFound';
import {
  chatConversationFolder,
  chatWorkspaceFolder,
  INBOX,
  UNIFIED,
} from '../../src/renderer/src/state/folders';
import { useUiStore } from '../../src/renderer/src/state/ui-store';
import { resetMessenger } from '../../src/renderer/test/support/messenger';
import { setOnline } from '../../src/renderer/test/support/search-palette';
import {
  askedSlack,
  chatPalette,
  chosenPlace,
  findRows,
  notes,
  OLDER,
  openChatSearch,
  pressButton,
  pressInSearch,
  rowsIn,
  searchFor,
  searchPlaces,
  slackAnswered,
  STORED,
} from './support/chat-search';
import {
  ACME_ID,
  places,
  SEVERKA_ID,
  type SlackDesktop,
  startSlackDesktop,
} from './support/slack-desktop';
import {
  ACME,
  GENERAL as GENERAL_ID,
  JANA,
  LONG,
  said,
  SEVERKA,
  TEXTS,
} from './support/slack-seed';

const GENERAL = chatConversationFolder(places.general);
const WORKSPACE = chatWorkspaceFolder(ACME_ID);
const EVERYTHING = 'Pošta aj Slack';

const manySaying = (text: string, count: number) =>
  Array.from({ length: count }, (_item, index) => said(JANA, text, 60 + index));

type Release = () => void;

const holdSearch = ({ door }: SlackDesktop, text: string): readonly Release[] => {
  const held: Release[] = [];
  door.wait = ({ method, params }) =>
    method === 'search.messages' && (params.query ?? '').includes(text)
      ? new Promise((resolve) => held.push(resolve))
      : Promise.resolve();
  return held;
};

const answerAll = (held: readonly Release[]): void => {
  held.forEach((release) => {
    release();
  });
};

describe('searching Slack messages', () => {
  let slack: SlackDesktop;

  beforeEach(async () => {
    resetMessenger();
    slack = await startSlackDesktop();
  });
  afterEach(async () => {
    setOnline(true);
    resetMessenger();
    await slack.close();
  });

  it('finds mail and Slack together in all messages, with the source of every message', async () => {
    await openChatSearch(slack, UNIFIED);
    expect(searchPlaces()).toEqual([EVERYTHING, 'Pošta']);

    searchFor('FAKTURU');
    await findRows(STORED, [TEXTS.invoice]);
    await waitFor(() => {
      expect(rowsIn('Maily').length).toBeGreaterThan(0);
    });
    const [row] = rowsIn(STORED);
    expect(row).toContain('Katka Malíková');
    expect(row).toContain(SEVERKA);
    const found = within(chatPalette()).getByRole('group', { name: STORED });
    expect([...found.querySelectorAll('mark')].map((mark) => mark.textContent)).toEqual([
      'faktúru',
    ]);
  });

  it('shows stored messages at once and adds only new ones from Slack', async () => {
    const held = holdSearch(slack, 'košík');
    await openChatSearch(slack, WORKSPACE);
    searchFor('košík');
    await findRows(STORED, [TEXTS.root]);
    await waitFor(() => {
      expect(held).toHaveLength(1);
    });
    const older = within(chatPalette()).getByRole('group', { name: OLDER });
    expect(older.getAttribute('aria-busy')).toBe('true');
    expect(rowsIn(OLDER)).toEqual([]);

    answerAll(held);
    await findRows(OLDER, ['pondelok', TEXTS.ancient]);
    expect(rowsIn(STORED)).toHaveLength(1);
  });

  it('never lets the answer to an older question replace a newer one', async () => {
    const late = holdSearch(slack, 'starý');
    await openChatSearch(slack, WORKSPACE);
    searchFor('starý');
    await waitFor(() => {
      expect(late).toHaveLength(1);
    });
    searchFor('tortička');
    await findRows(STORED, [TEXTS.cake]);

    answerAll(late);
    await waitFor(() => {
      expect(askedSlack(slack)).toEqual(['starý', 'tortička']);
    });
    await slackAnswered();
    expect(rowsIn(STORED).join()).toContain(TEXTS.cake);
    expect(rowsIn(OLDER)).toEqual([]);
  });

  it('starts in the open conversation and widens to the workspace and to everything', async () => {
    await openChatSearch(slack, GENERAL);
    expect(searchPlaces()).toEqual(['#vseobecne', ACME, EVERYTHING]);
    searchFor('faktúru');
    await slackAnswered();
    expect(rowsIn(STORED)).toEqual([]);
    expect(askedSlack(slack)).toEqual(['faktúru in:vseobecne']);

    pressInSearch('Enter');
    expect(chosenPlace()).toBe(ACME);
    await slackAnswered();
    expect(rowsIn(STORED)).toEqual([]);

    pressInSearch('Enter');
    expect(chosenPlace()).toBe(EVERYTHING);
    await findRows(STORED, [TEXTS.invoice]);
  });

  it('searches only the workspace whose list is open', async () => {
    await openChatSearch(slack, WORKSPACE);
    expect(chosenPlace()).toBe(ACME);
    searchFor('faktúru');
    await slackAnswered();
    expect(rowsIn(STORED)).toEqual([]);
    expect(slack.acme.requestsTo('search.messages')).toHaveLength(1);
    expect(slack.severka.requestsTo('search.messages')).toEqual([]);
  });

  it('opens the chosen message with the keyboard', async () => {
    await openChatSearch(slack, WORKSPACE);
    searchFor('tortička');
    await findRows(STORED, [TEXTS.cake]);
    pressInSearch('Enter');

    expect(screen.queryByRole('dialog', { name: /^Hľadať / })).toBeNull();
    expect(useUiStore.getState().openConversationId).toBe(places.random);
    const text = await screen.findByText(TEXTS.cake, { selector: '.cm.marked *' });
    expect(text.closest('article')).toBe(document.activeElement);
  });

  it('says that nothing was found', async () => {
    await openChatSearch(slack, WORKSPACE);
    searchFor('neexistuje');
    await slackAnswered();
    expect(chatPalette().textContent).toContain('V uložených správach nič pre „neexistuje“.');
    expect(rowsIn(OLDER)).toEqual([]);
  });

  it('keeps to stored messages while the device is offline', async () => {
    await openChatSearch(slack, WORKSPACE);
    setOnline(false);
    searchFor('migráciu');
    await findRows(STORED, [TEXTS.last]);
    expect(notes()).toEqual([CHAT_OFFLINE_NOTE]);
    expect(askedSlack(slack)).toEqual([]);
  });

  it('says when Slack limits searching and asks again on request', async () => {
    slack.acme.failNext('search.messages', { status: 429, headers: { 'retry-after': '1' } });
    await openChatSearch(slack, WORKSPACE);
    searchFor('konci roka');
    await waitFor(() => {
      expect(notes().join()).toContain(CHAT_LIMITED_NOTE);
    });
    await new Promise((resolve) => setTimeout(resolve, 1_100));
    pressButton('Skúsiť znova');
    await findRows(OLDER, [TEXTS.ancient]);
    expect(notes()).toEqual([]);
  });

  it('says when Slack did not go through all older messages', async () => {
    slack.acme.messages.set(LONG, manySaying('Porada o rozpočte', 600));
    await openChatSearch(slack, chatConversationFolder(places.group));
    searchFor('porada');
    await waitFor(() => {
      expect(notes()).toEqual([CHAT_INCOMPLETE_NOTE]);
    });
  });

  it('adds a message that arrives while the search is open without asking Slack again', async () => {
    await openChatSearch(slack, WORKSPACE);
    searchFor('rozpočet');
    await slackAnswered();
    expect(rowsIn(STORED)).toEqual([]);

    const { ts, user, text } = said(JANA, 'Nový rozpočet je hotový.', 1);
    slack.acme.socket.sendEvent({
      type: 'message',
      channel: GENERAL_ID,
      channel_type: 'channel',
      ts,
      user,
      text,
    });
    await findRows(STORED, ['Nový rozpočet je hotový.']);
    expect(askedSlack(slack)).toHaveLength(1);
  });

  it('follows an old message that is edited and then deleted while the search is open', async () => {
    await openChatSearch(slack, WORKSPACE);
    searchFor('košík');
    await findRows(OLDER, ['pondelok', TEXTS.ancient]);
    const channel = GENERAL_ID;
    const said = slack.acme.messages.get(channel) ?? [];
    const others = said.filter(({ text }) => text !== TEXTS.ancient);
    const [ancient] = said.filter(({ text }) => text === TEXTS.ancient);
    expect(ancient).toBeDefined();
    const message = { ...ancient, text: 'Starý košík ostáva.', edited: { user: JANA, ts: '1.0' } };

    slack.acme.messages.set(channel, [...others, message as (typeof said)[number]]);
    slack.acme.socket.sendEvent({ type: 'message', subtype: 'message_changed', channel, message });
    await findRows(OLDER, ['pondelok', 'Starý košík ostáva.']);

    slack.acme.messages.set(channel, others);
    slack.acme.socket.sendEvent({
      type: 'message',
      subtype: 'message_deleted',
      channel,
      deleted_ts: message.ts,
    });
    await findRows(OLDER, ['pondelok']);
  });

  it('drops the messages of a conversation hidden meanwhile', async () => {
    await slack.client.updateConnection({ id: ACME_ID, showAll: false });
    await slack.client.setConversationVisible({ id: places.general, visible: true });
    await slack.client.setConversationVisible({ id: places.random, visible: true });
    await openChatSearch(slack, WORKSPACE);
    searchFor('košík');
    await findRows(STORED, [TEXTS.root]);
    await findRows(OLDER, ['pondelok', TEXTS.ancient]);

    await slack.client.setConversationVisible({ id: places.general, visible: false });
    await findRows(STORED, []);
    await findRows(OLDER, []);
  });

  it('leaves Slack out when a filter only mail knows is on', async () => {
    await openChatSearch(slack, UNIFIED);
    searchFor('faktúru');
    await findRows(STORED, [TEXTS.invoice]);
    pressButton('Neprečítané');
    await findRows(STORED, []);
    expect(chatPalette().textContent).toContain(MAIL_FILTERS_NOTE);
  });

  it('offers no places without a connected workspace', async () => {
    await slack.client.disconnect(ACME_ID);
    await slack.client.disconnect(SEVERKA_ID);
    await openChatSearch(slack, INBOX, { connected: false });
    searchFor('faktúru');
    expect(searchPlaces()).toEqual([]);
    expect(screen.getByRole('dialog', { name: 'Hľadať v pošte' })).toBeDefined();
    expect(askedSlack(slack)).toEqual([]);
  });
});
