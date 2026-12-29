import { type ChatBlock, type ChatInline, chatMention } from '@relay/shared';
import { describe, expect, it } from 'vitest';
import { editableText } from '../src/features/messenger/message/editable-text';
import { paragraph } from './support/chat-messages';

const text = (value: string, style: Partial<ChatInline & { type: 'text' }> = {}): ChatInline => ({
  type: 'text',
  text: value,
  bold: false,
  italic: false,
  strike: false,
  code: false,
  ...style,
});

const textOf = (...content: ChatInline[]) =>
  editableText({ blocks: [{ type: 'paragraph', content }] });

describe('editable text of a message', () => {
  it('keeps plain text with its line breaks and joins paragraphs by a new line', () => {
    expect(editableText({ blocks: [paragraph('prvý\n\ndruhý'), paragraph('tretí')] })).toBe(
      'prvý\n\ndruhý\ntretí',
    );
  });

  it('writes mentions, emoji and plain links in the form they are sent in', () => {
    expect(
      textOf(
        { type: 'member', memberId: 'U2', label: 'Jana' },
        text(' pozri '),
        { type: 'link', url: 'https://example.com/a?b=1&c=2', text: '' },
        text(' '),
        { type: 'link', url: 'https://example.com', text: 'https://example.com' },
        text(' '),
        { type: 'emoji', name: 'tada', skinTone: null },
        { type: 'emoji', name: 'wave', skinTone: 3 },
      ),
    ).toBe(
      `${chatMention('U2')} pozri https://example.com/a?b=1&c=2 https://example.com :tada::wave::skin-tone-3:`,
    );
  });

  it.each<[string, ChatInline]>([
    ['bold', text('x', { bold: true })],
    ['italic', text('x', { italic: true })],
    ['strike', text('x', { strike: true })],
    ['code', text('x', { code: true })],
    ['titled link', { type: 'link', url: 'https://example.com', text: 'návod' }],
    ['group mention', { type: 'group', label: 'tím' }],
    ['broadcast mention', { type: 'broadcast', range: 'here' }],
    ['conversation mention', { type: 'conversation', externalId: 'C2', label: 'program' }],
    ['typed text that would become a mention', text('napíš <@U2>')],
  ])('refuses a message with %s', (_name, inline) => {
    expect(textOf(text('úvod '), inline)).toBeNull();
  });

  it.each<[string, ChatBlock]>([
    ['quote', { type: 'quote', content: [text('x')] }],
    ['code block', { type: 'code', text: 'x' }],
    ['list', { type: 'list', ordered: false, indent: 0, items: [[text('x')]] }],
    ['image', { type: 'image', url: 'https://example.com/a.png', alt: '' }],
    ['divider', { type: 'divider' }],
  ])('refuses a message with a %s', (_name, block) => {
    expect(editableText({ blocks: [paragraph('úvod'), block] })).toBeNull();
  });

  it('refuses a message without blocks', () => {
    expect(editableText({ blocks: [] })).toBeNull();
  });
});
