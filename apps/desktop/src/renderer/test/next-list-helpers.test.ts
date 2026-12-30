import type { ChatBlock } from '@relay/shared';
import { describe, expect, it } from 'vitest';
import { snippetOf } from '../src/features/next/message-snippet';
import { selectedNextKey, steppedNextKey } from '../src/features/next/next-selection';
import { chatMessage } from './support/chat-messages';

const SENT = new Date('2026-12-30T10:00:00.000Z');

const mention = (memberId: string, label: string): ChatBlock => ({
  type: 'paragraph',
  content: [{ type: 'member', memberId, label }],
});

describe('selected row', () => {
  it('starts on the first row and keeps the chosen one wherever it moves', () => {
    expect(selectedNextKey(null, [], ['a', 'b'])).toBe('a');
    expect(selectedNextKey('b', ['a', 'b'], ['new', 'a', 'b'])).toBe('b');
    expect(selectedNextKey(null, [], [])).toBeNull();
  });

  it('moves to the nearest row that is left when the chosen one is gone', () => {
    expect(selectedNextKey('b', ['a', 'b', 'c'], ['new', 'a', 'c'])).toBe('c');
    expect(selectedNextKey('c', ['a', 'b', 'c'], ['new', 'a', 'b'])).toBe('b');
    expect(selectedNextKey('gone', ['x'], ['a', 'b'])).toBe('a');
  });

  it('steps by one and stops at both ends', () => {
    expect(steppedNextKey('a', ['a', 'b'], 1)).toBe('b');
    expect(steppedNextKey('b', ['a', 'b'], 1)).toBe('b');
    expect(steppedNextKey('a', ['a', 'b'], -1)).toBe('a');
    expect(steppedNextKey(null, ['a', 'b'], -1)).toBe('a');
  });
});

describe('message in a row', () => {
  it('names the owner as @ty and leaves other mentions alone', () => {
    const message = chatMessage(SENT, {
      text: 'Ahoj @Jana,\n@Peter to vie',
      blocks: [mention('U1', 'Jana'), mention('U2', 'Peter')],
    });

    expect(snippetOf(message, 'U1')).toEqual([
      { text: 'Ahoj ', isMe: false },
      { text: '@ty', isMe: true },
      { text: ', @Peter to vie', isMe: false },
    ]);
  });

  it('names the attachment of a message without text', () => {
    const file = {
      id: 'F1',
      name: 'navrh.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 10,
      isImage: false,
      externalUrl: null,
    };

    expect(snippetOf(chatMessage(SENT, { text: '', files: [file] }), 'U1')).toEqual([
      { text: 'Príloha: navrh.pdf', isMe: false },
    ]);
  });
});
