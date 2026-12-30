import { describe, expect, it } from 'vitest';
import {
  type ConversationEntry,
  conversationEntries,
} from '../src/features/messenger/entries/conversation-entries';
import { chatMessage, tsAt } from './support/chat-messages';

const NOW = new Date(2026, 11, 29, 12, 0);
const at = (day: number, hours: number, minutes: number) => new Date(2026, 11, day, hours, minutes);

const shapeOf = (entries: readonly ConversationEntry[]) =>
  entries.map((entry) => {
    if (entry.kind === 'message') {
      return `${entry.message.text}${entry.grouped ? '+' : ''}`;
    }
    return entry.kind === 'day' ? `[${entry.label}]` : `<${entry.kind}>`;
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

    expect(build({ messages })).toEqual(['[Nedeľa 20. 12.]', 'a', '[Včera]', 'b', '[Dnes]', 'c']);
  });

  it('groups consecutive messages of one author within five minutes', () => {
    const messages = [
      chatMessage(at(29, 9, 0), { text: 'a' }),
      chatMessage(at(29, 9, 4), { text: 'b' }),
      chatMessage(at(29, 9, 10), { text: 'c' }),
      chatMessage(at(29, 9, 11), { text: 'd', authorId: 'U3', authorName: 'Peter' }),
    ];

    expect(build({ messages })).toEqual(['[Dnes]', 'a', 'b+', 'c', 'd']);
  });

  it('never groups system messages', () => {
    const messages = [
      chatMessage(at(29, 9, 0), { text: 'a' }),
      chatMessage(at(29, 9, 1), { text: 'b', isSystem: true }),
      chatMessage(at(29, 9, 2), { text: 'c' }),
    ];

    expect(build({ messages })).toEqual(['[Dnes]', 'a', 'b', 'c']);
  });

  it('never puts the new messages line before a system event', () => {
    const messages = [
      chatMessage(at(29, 9, 0), { text: 'a' }),
      chatMessage(at(29, 9, 1), { text: 'b', isSystem: true }),
      chatMessage(at(29, 9, 2), { text: 'c' }),
    ];
    const unreadAfter = tsAt(at(29, 9, 0));

    expect(build({ messages, unreadAfter })).toEqual(['[Dnes]', 'a', 'b', '<unread>', 'c']);
    expect(build({ messages: messages.slice(0, 2), unreadAfter })).toEqual(['[Dnes]', 'a', 'b']);
  });

  it('puts the new messages line before the first unread message of someone else', () => {
    const messages = [
      chatMessage(at(29, 9, 0), { text: 'a' }),
      chatMessage(at(29, 9, 1), { text: 'b', isOwn: true, authorId: 'U1', authorName: 'Ja' }),
      chatMessage(at(29, 9, 2), { text: 'c' }),
      chatMessage(at(29, 9, 3), { text: 'd' }),
    ];

    expect(build({ messages, unreadAfter: tsAt(at(29, 9, 0)) })).toEqual([
      '[Dnes]',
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
    expect(build({ messages })[0]).toBe('[Dnes]');
  });
});
