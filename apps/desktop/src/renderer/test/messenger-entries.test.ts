import { describe, expect, it } from 'vitest';
import {
  type ConversationEntry,
  conversationEntries,
} from '../src/features/messenger/entries/conversation-entries';
import { threadEntries } from '../src/features/messenger/entries/thread-entries';
import { chatMessage, tsAt } from './support/chat-messages';

const TODAY = '[Dnes, 29. decembra]';
const NOW = new Date(2026, 11, 29, 12, 0);
const at = (day: number, hours: number, minutes: number) => new Date(2026, 11, day, hours, minutes);

const shapeOf = (entries: readonly ConversationEntry[]) =>
  entries.map((entry) => {
    if (entry.kind === 'message') {
      return `${entry.message.text}${entry.grouped ? '+' : ''}`;
    }
    return 'label' in entry ? `[${entry.label}]` : `<${entry.kind}>`;
  });

const build = (options: Partial<Parameters<typeof conversationEntries>[0]>) =>
  shapeOf(
    conversationEntries({ messages: [], unreadAfter: null, complete: false, now: NOW, ...options }),
  );

describe('conversation entries', () => {
  it('separates days and names the recent ones', () => {
    const messages = [
      chatMessage(at(20, 9, 0), { text: 'a' }),
      chatMessage(at(28, 9, 0), { text: 'b' }),
      chatMessage(at(29, 9, 0), { text: 'c' }),
    ];

    expect(build({ messages })).toEqual([
      '[Nedeľa, 20. decembra]',
      'a',
      '[Včera, 28. decembra]',
      'b',
      TODAY,
      'c',
    ]);
  });

  it('groups consecutive messages of one author within five minutes', () => {
    const messages = [
      chatMessage(at(29, 9, 0), { text: 'a' }),
      chatMessage(at(29, 9, 4), { text: 'b' }),
      chatMessage(at(29, 9, 10), { text: 'c' }),
      chatMessage(at(29, 9, 11), { text: 'd', authorId: 'U3', authorName: 'Peter' }),
    ];

    expect(build({ messages })).toEqual([TODAY, 'a', 'b+', 'c', 'd']);
  });

  it('never groups system messages', () => {
    const messages = [
      chatMessage(at(29, 9, 0), { text: 'a' }),
      chatMessage(at(29, 9, 1), { text: 'b', isSystem: true }),
      chatMessage(at(29, 9, 2), { text: 'c' }),
    ];

    expect(build({ messages })).toEqual([TODAY, 'a', 'b', 'c']);
  });

  it('never puts the new messages line before a system event', () => {
    const messages = [
      chatMessage(at(29, 9, 0), { text: 'a' }),
      chatMessage(at(29, 9, 1), { text: 'b', isSystem: true }),
      chatMessage(at(29, 9, 2), { text: 'c' }),
    ];
    const unreadAfter = tsAt(at(29, 9, 0));

    expect(build({ messages, unreadAfter })).toEqual([TODAY, 'a', 'b', '<unread>', 'c']);
    expect(build({ messages: messages.slice(0, 2), unreadAfter })).toEqual([TODAY, 'a', 'b']);
  });

  it('puts the new messages line before the first unread message of someone else', () => {
    const messages = [
      chatMessage(at(29, 9, 0), { text: 'a' }),
      chatMessage(at(29, 9, 1), { text: 'b', isOwn: true, authorId: 'U1', authorName: 'Ja' }),
      chatMessage(at(29, 9, 2), { text: 'c' }),
      chatMessage(at(29, 9, 3), { text: 'd' }),
    ];

    expect(build({ messages, unreadAfter: tsAt(at(29, 9, 0)) })).toEqual([
      TODAY,
      'a',
      'b',
      '<unread>',
      'c',
      'd+',
    ]);
  });

  it('marks the start only when the whole history is loaded', () => {
    const messages = [chatMessage(at(29, 9, 0), { text: 'a' })];

    expect(build({ messages, complete: true })[0]).toBe('<start>');
    expect(build({ messages })[0]).toBe(TODAY);
  });
});

describe('thread entries', () => {
  const root = chatMessage(at(28, 9, 0), { text: 'otázka' });
  const thread = (messages: Parameters<typeof threadEntries>[0]['messages']) =>
    shapeOf(threadEntries({ messages, threadTs: root.ts, now: NOW }));

  it('counts the replies under the root and starts them ungrouped', () => {
    const replies = [
      chatMessage(at(28, 9, 1), { text: 'a' }),
      chatMessage(at(28, 9, 2), { text: 'b' }),
    ];

    expect(thread([root, ...replies])).toEqual(['otázka', '[2 odpovede]', 'a', 'b+']);
  });

  it('separates only the days that follow the root', () => {
    const reply = chatMessage(at(29, 9, 1), { text: 'a' });

    expect(thread([root, reply])).toEqual(['otázka', '[1 odpoveď]', TODAY, 'a']);
  });

  it('shows a root without replies alone', () => {
    expect(thread([root])).toEqual(['otázka']);
  });

  it('keeps the day when the root is no longer stored', () => {
    expect(thread([chatMessage(at(29, 9, 1), { text: 'a' })])).toEqual([TODAY, 'a']);
  });
});
