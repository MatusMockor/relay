import { describe, expect, it } from 'vitest';
import {
  chatLiteralText,
  type ChatReference,
  chatReferenceToken,
  chatTextParts,
  isUnreadChatMessage,
  splitChatOutgoingText,
} from '../src/domain';

describe('chat text references', () => {
  const REFERENCES: readonly ChatReference[] = [
    { type: 'member', memberId: 'U0OTHER' },
    { type: 'conversation', externalId: 'C0GENERAL' },
    { type: 'broadcast', range: 'here' },
    { type: 'broadcast', range: 'channel' },
    { type: 'broadcast', range: 'everyone' },
  ];

  it('writes references in the form Slack expects and reads them back', () => {
    const text = REFERENCES.map(chatReferenceToken).join('');

    expect(text).toBe('<@U0OTHER><#C0GENERAL><!here><!channel><!everyone>');
    expect(chatTextParts(text)).toEqual(REFERENCES);
  });

  it.each([
    'mail@firma.sk a @Jana, 1 < 2 && 3 > 2',
    '<@U0OTHER> <#C0GENERAL> <!here>',
    '<\\@U0OTHER> <\\\\!channel>',
    '&lt;@U0OTHER&gt; <!subteam^S1> <@U1|x>',
    '<<@U0OTHER>>',
  ])('keeps typed text %s as text', (typed) => {
    const literal = chatLiteralText(typed);

    expect(chatTextParts(literal)).toEqual([{ type: 'text', text: typed }]);
    expect(splitChatOutgoingText(literal)).toEqual([{ type: 'text', text: typed }]);
  });

  it('leaves text without references untouched', () => {
    expect(chatLiteralText('a < b @Jana <b>')).toBe('a < b @Jana <b>');
  });

  it('shows only members to readers that do not know other references', () => {
    expect(splitChatOutgoingText('Ahoj <@U1> v <#C1> <!here>')).toEqual([
      { type: 'text', text: 'Ahoj ' },
      { type: 'member', memberId: 'U1' },
      { type: 'text', text: ' v <#C1> <!here>' },
    ]);
  });
});

describe('unread chat messages', () => {
  const message = { ts: '1766998800.000002', isOwn: false, isSystem: false };

  it('counts only newer messages written by someone else', () => {
    expect(isUnreadChatMessage(message, null)).toBe(true);
    expect(isUnreadChatMessage(message, '1766998800.000001')).toBe(true);
    expect(isUnreadChatMessage(message, message.ts)).toBe(false);
    expect(isUnreadChatMessage({ ...message, isOwn: true }, null)).toBe(false);
    expect(isUnreadChatMessage({ ...message, isSystem: true }, null)).toBe(false);
  });
});
