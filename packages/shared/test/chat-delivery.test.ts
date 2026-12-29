import { describe, expect, it } from 'vitest';
import { type ChatBlock, type ChatInline, chatLiteralText, deliveredChatText } from '../src/domain';

const text = (value: string, style: { bold?: boolean; code?: boolean } = {}): ChatInline => ({
  type: 'text',
  text: value,
  bold: false,
  italic: false,
  strike: false,
  code: false,
  ...style,
});

const paragraph = (...content: ChatInline[]): ChatBlock => ({ type: 'paragraph', content });

const member = (memberId: string, label: string): ChatInline => ({
  type: 'member',
  memberId,
  label,
});

const conversation = (externalId: string, label: string): ChatInline => ({
  type: 'conversation',
  externalId,
  label,
});

const isDelivered = (sent: string, ...blocks: ChatBlock[]): boolean =>
  deliveredChatText(sent)({ blocks });

describe('delivered chat text', () => {
  it.each(['general', 'C1ABC', ''])('recognises references labelled "%s"', (label) => {
    const delivered = paragraph(
      member('U1ABC', label),
      text(' '),
      conversation('C1ABC', label),
      text(' '),
      { type: 'broadcast', range: 'here' },
    );

    expect(isDelivered('<@U1ABC> <#C1ABC> <!here>', delivered)).toBe(true);
  });

  it('tells different references with the same label apart', () => {
    expect(isDelivered('<@U1ABC>', paragraph(member('U2ABC', 'Jana')))).toBe(false);
    expect(isDelivered('<#C1ABC>', paragraph(conversation('C2ABC', 'general')))).toBe(false);
    expect(isDelivered('<!here>', paragraph({ type: 'broadcast', range: 'channel' }))).toBe(false);
  });

  it('does not take a reference for typed text', () => {
    const broadcast = paragraph({ type: 'broadcast', range: 'channel' });

    expect(isDelivered(chatLiteralText('<!channel>'), broadcast)).toBe(false);
    expect(isDelivered('@channel', broadcast)).toBe(false);
    expect(isDelivered(chatLiteralText('<!channel>'), paragraph(text('<!channel>')))).toBe(true);
  });

  it('recognises a reference that was delivered as text', () => {
    expect(isDelivered('<@nikto> <#C1ABC>', paragraph(text('<@nikto> <#C1ABC>')))).toBe(true);
    expect(isDelivered('`<#C1ABC>`', paragraph(text('#C1ABC', { code: true })))).toBe(true);
  });

  it.each([
    ['<@U1ABC>', '@U1ABC'],
    ['<#C1ABC>', '#C1ABC'],
    ['`a` <!here> `b`', 'a !here b'],
  ])('does not confirm %s by the plain text %s', (sent, delivered) => {
    expect(isDelivered(sent, paragraph(text(delivered)))).toBe(false);
  });

  it('compares references by their exact id', () => {
    expect(isDelivered('<@U_123>', paragraph(member('U123', 'Jana')))).toBe(false);
    expect(isDelivered('<#C123>', paragraph(conversation('C12_3', 'general')))).toBe(false);
    expect(isDelivered('_<@U_123>_', paragraph(member('U_123', 'Jana')))).toBe(true);
    expect(isDelivered('<@U_123>', paragraph(text('<@U_123>')))).toBe(true);
  });

  it('ignores formatting, spacing and the split into blocks', () => {
    const delivered = [
      paragraph(text('Pozri ('), text('toto', { bold: true }), text(')')),
      { type: 'code', text: 'a.b < c' },
      paragraph({ type: 'emoji', name: 'wave', skinTone: 3 }),
    ] satisfies ChatBlock[];

    expect(isDelivered('Pozri  (*toto*)\n```a.b < c```\n:wave::skin-tone-3:', ...delivered)).toBe(
      true,
    );
    expect(isDelivered('Pozri (*toto*)\n```axb < c```', ...delivered)).toBe(false);
  });
});
