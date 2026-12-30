import { type ChatBlock, type ChatInline } from '@relay/shared';
import { describe, expect, it } from 'vitest';
import { outgoingText } from '../src/features/messenger/mentions/mention-text';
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
    expect(editableText({ blocks: [paragraph('prvý\n\ndruhý'), paragraph('tretí')] })?.text).toBe(
      'prvý\n\ndruhý\ntretí',
    );
  });

  it('shows names of mentions and sends their original ids', () => {
    const value = textOf(
      { type: 'member', memberId: 'U2', label: 'Jana' },
      text(' pozri '),
      { type: 'link', url: 'https://example.com/a?b=1&c=2', text: '' },
      text(' '),
      { type: 'link', url: 'https://example.com', text: 'https://example.com' },
      text(' '),
      { type: 'emoji', name: 'tada', skinTone: null },
      { type: 'emoji', name: 'wave', skinTone: 3 },
      text(' '),
      { type: 'conversation', externalId: 'C2', label: 'program' },
      text(' '),
      { type: 'broadcast', range: 'here' },
      text(' <@U3>'),
    );
    const rest =
      'pozri https://example.com/a?b=1&c=2 https://example.com :tada::wave::skin-tone-3:';

    expect(value?.text).toBe(`@Jana ${rest} #program @here <@U3>`);
    expect(value === null ? null : outgoingText(value)).toBe(`<@U2> ${rest} <#C2> <!here> <\\@U3>`);
  });

  it('prefers the current name of a member over the stored label', () => {
    const block: ChatBlock = {
      type: 'paragraph',
      content: [{ type: 'member', memberId: 'U2', label: 'U2' }],
    };

    expect(editableText({ blocks: [block] }, () => 'Jana Malá')?.text).toBe('@Jana Malá');
  });

  it.each<[string, ChatInline]>([
    ['bold', text('x', { bold: true })],
    ['italic', text('x', { italic: true })],
    ['strike', text('x', { strike: true })],
    ['code', text('x', { code: true })],
    ['titled link', { type: 'link', url: 'https://example.com', text: 'návod' }],
    ['group mention', { type: 'group', label: 'tím' }],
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
