// @vitest-environment jsdom
import { demoChatIds } from '@relay/client/demo';
import type { ChatBlock, ChatMessage } from '@relay/shared';
import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mentionsSelf } from '../src/features/messenger/message/mentions-self';
import { chatMessage } from './support/chat-messages';
import {
  chooseMenuItem,
  click,
  composer,
  messageFeed,
  messageRow,
  messengerClient,
  MESSENGER_NOW,
  openMessageMenu,
  pagedMessages,
  pressIn,
  renderMessenger,
  resetMessenger,
  typeInto,
} from './support/messenger';

const NAME = 'Odovzdať agentovi';
const THREAD_FEED = 'Správy vo vlákne';
const ROOT = 'Zákazník schválil';
const PLAIN = 'Podrobnosti sú v tikete';

const mention = (memberId: string): ChatBlock => ({
  type: 'paragraph',
  content: [{ type: 'member', memberId, label: 'niekto' }],
});

const handed: string[] = [];

const extensions = [
  {
    id: 'launcher',
    label: `${NAME}…`,
    shortcut: { label: NAME, icon: 'robot', key: 'h' },
    run: (message: ChatMessage) => {
      handed.push(message.text);
    },
  },
] as const;

const linkIn = (row: HTMLElement): HTMLElement | null => {
  const link = within(row).queryByText(NAME);
  return link?.closest<HTMLElement>('.cm-links') ?? null;
};

const focusRow = async (text: string, feed?: string): Promise<HTMLElement> => {
  const row = await messageRow(text, feed);
  act(() => {
    row.focus();
  });
  return row;
};

const coverChannel = (): void => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 500, 600),
  );
};

beforeEach(() => {
  resetMessenger();
  handed.length = 0;
});
afterEach(() => {
  vi.restoreAllMocks();
  resetMessenger();
});

describe('handing a message over', () => {
  it('is always visible on a mention and next to the replies', async () => {
    const demo = messengerClient();
    const [connection] = await demo.listConnections();
    const self = connection?.selfMemberId ?? '';
    const sentAt = new Date(MESSENGER_NOW.getTime() - 60_000);
    const asked = chatMessage(sentAt, {
      text: 'pozrieš sa?',
      blocks: [mention(self)],
      replyCount: 2,
    });
    renderMessenger({ client: messengerClient(pagedMessages([asked])), extensions });
    const row = await messageRow('@');
    const links = linkIn(row);

    expect(links).not.toBeNull();
    expect(within(row).getAllByRole('button', { name: NAME })).toHaveLength(1);
    expect(links?.textContent).toBe(`2 odpovede${NAME}`);
    click(within(row).getByRole('button', { name: NAME }));
    expect(handed).toEqual(['pozrieš sa?']);
  });

  it('waits in the toolbar of other messages', async () => {
    renderMessenger({ extensions });
    const row = await messageRow(PLAIN);

    expect(linkIn(row)).toBeNull();
    click(
      within(within(row).getByRole('group', { name: 'Akcie so správou' })).getByRole('button', {
        name: NAME,
      }),
    );
    expect(handed).toHaveLength(1);
  });

  it('is visible on the message whose thread is open, in both columns', async () => {
    renderMessenger({ extensions });
    click(await screen.findByRole('button', { name: /3 odpovede/ }));
    const root = await messageRow(ROOT, THREAD_FEED);

    expect(linkIn(root)).not.toBeNull();
    const inChannel = await messageRow(ROOT);
    expect(linkIn(inChannel)).not.toBeNull();
    expect(inChannel.classList.contains('on')).toBe(true);
    expect(root.classList.contains('on')).toBe(false);
  });

  it('is offered nowhere without the launcher', async () => {
    renderMessenger();
    await messageRow(PLAIN);

    expect(screen.queryByRole('button', { name: NAME })).toBeNull();
  });
});

describe('a message that is being edited', () => {
  const OWN = 'Odhady k platbám';
  const editor = () =>
    screen.findByRole<HTMLTextAreaElement>('textbox', { name: 'Upraviť správu' });
  const handOverButtons = (row: HTMLElement) =>
    within(row).queryAllByRole('button', { name: NAME });

  it('cannot be handed over until the edit is cancelled or saved', async () => {
    renderMessenger({ extensions });
    const row = await messageRow(OWN);
    pressIn(row, 'r');
    await messageFeed(THREAD_FEED);
    const inThread = await messageRow(OWN, THREAD_FEED);
    expect(handOverButtons(row)).toHaveLength(1);
    expect(handOverButtons(inThread)).toHaveLength(1);

    await chooseMenuItem(OWN, 'Upraviť');
    typeInto(await editor(), 'Odhady doplním v utorok.');
    expect(handOverButtons(row)).toHaveLength(0);
    expect(handOverButtons(inThread)).toHaveLength(0);
    pressIn(row, 'h');
    pressIn(inThread, 'h');
    const menu = await openMessageMenu(OWN, THREAD_FEED);
    expect(within(menu).queryByRole('menuitem', { name: `${NAME}…` })).toBeNull();
    pressIn(menu, 'Escape');
    expect(handed).toEqual([]);

    pressIn(await editor(), 'Escape');
    expect(handOverButtons(row)).toHaveLength(1);
    await chooseMenuItem(OWN, 'Upraviť');
    typeInto(await editor(), 'Odhady doplním v utorok.');
    pressIn(await editor(), 'Enter');
    const saved = await messageRow('Odhady doplním v utorok.');
    await waitFor(() => {
      expect(handOverButtons(saved)).toHaveLength(1);
    });
    click(within(saved).getByRole('button', { name: NAME }));
    expect(handed).toEqual(['Odhady doplním v utorok.']);
  });
});

describe('a mention of the reader', () => {
  const message = (patch: Partial<ChatMessage>) => chatMessage(MESSENGER_NOW, patch);

  it.each<[string, Partial<ChatMessage>, boolean]>([
    ['the reader', { blocks: [mention('U1')] }, true],
    ['somebody else', { blocks: [mention('U9')] }, false],
    [
      'everyone in the channel',
      { blocks: [{ type: 'paragraph', content: [{ type: 'broadcast', range: 'channel' }] }] },
      true,
    ],
    [
      'the reader in a list',
      {
        blocks: [
          {
            type: 'list',
            ordered: false,
            indent: 0,
            items: [[{ type: 'member', memberId: 'U1', label: 'ja' }]],
          },
        ],
      },
      true,
    ],
    ['the reader by themselves', { blocks: [mention('U1')], isOwn: true }, false],
  ])('recognizes %s', (_name, patch, expected) => {
    expect(mentionsSelf(message(patch), 'U1')).toBe(expected);
  });
});

describe('the keyboard on a message', () => {
  it('hands over with H and leaves the focus on the message', async () => {
    renderMessenger({ extensions });
    const row = await focusRow(PLAIN);
    pressIn(row, 'h');

    expect(handed).toHaveLength(1);
    expect(document.activeElement).toBe(row);
    pressIn(row, 'h', { metaKey: true });
    expect(handed).toHaveLength(1);
  });

  it('replies with R, first by opening the thread and then in the open one', async () => {
    renderMessenger({ extensions });
    const row = await focusRow(ROOT);
    pressIn(row, 'r');
    await messageFeed(THREAD_FEED);
    const field = composer('Odpovedať vo vlákne');
    expect(document.activeElement).toBe(field);
    typeInto(field, 'rozpísané');

    pressIn(await focusRow(ROOT), 'r');
    expect(document.activeElement).toBe(field);
    pressIn(await focusRow('Super!', THREAD_FEED), 'r');
    expect(document.activeElement).toBe(field);
    expect(field.value).toBe('rozpísané');
  });

  it('closes the thread with Escape and returns to the message it was opened from', async () => {
    renderMessenger({ extensions });
    const row = await focusRow(ROOT);
    pressIn(row, 'Enter');
    await messageFeed(THREAD_FEED);
    pressIn(composer('Odpovedať vo vlákne'), 'Escape');
    pressIn(document.body, 'Escape');

    expect(screen.queryByRole('complementary', { name: 'Vlákno' })).toBeNull();
    expect(document.activeElement).toBe(row);
  });
});

describe('a thread in a narrow window', () => {
  it('replaces the conversation and leads back to it', async () => {
    coverChannel();
    renderMessenger({ extensions });
    const row = await focusRow(ROOT);
    pressIn(row, 'Enter');
    await messageFeed(THREAD_FEED);

    const channel = screen.getByRole('region', { name: 'Konverzácia' });
    expect(channel.hasAttribute('inert')).toBe(true);
    expect(screen.queryByRole('button', { name: 'Zavrieť vlákno' })).toBeNull();
    click(screen.getByRole('button', { name: 'Späť do konverzácie' }));

    expect(channel.hasAttribute('inert')).toBe(false);
    await waitFor(() => {
      expect(document.activeElement).toBe(row);
    });
  });

  it('takes the focus also where nothing can be written', async () => {
    coverChannel();
    renderMessenger({
      client: messengerClient({}, { readOnly: true }),
      conversationId: demoChatIds.general,
    });
    click(await screen.findByRole('button', { name: /3 odpovede/ }));
    await messageFeed(THREAD_FEED);

    const pane = screen.getByRole('complementary', { name: 'Vlákno' });
    expect(pane.contains(document.activeElement)).toBe(true);
  });
});
