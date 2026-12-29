import type { ChatInline } from '@relay/shared/domain';
import { ChatBlockSchema, chatLiteralText } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { SlackDirectory } from '../src/directory/slack-directory';
import { messageBlocks } from '../src/text/message-blocks';
import { mrkdwnBlocks } from '../src/text/mrkdwn-blocks';
import { mrkdwnInlines } from '../src/text/mrkdwn-inlines';
import { outgoingText } from '../src/text/outgoing-text';
import { plainText } from '../src/text/plain-text';

const labels = new SlackDirectory('U0OWNER');
labels.rememberMember('U1ALICE', {
  id: 'U1ALICE',
  displayName: 'Alica',
  avatarUrl: null,
  isBot: false,
  handle: 'alica',
});
labels.nameConversation('C1', 'general');
labels.replaceGroups([{ id: 'S1', handle: 'vyvoj' }]);

type Style = Partial<Record<'bold' | 'italic' | 'strike' | 'code', boolean>>;

const text = (value: string, style: Style = {}): ChatInline => ({
  type: 'text',
  text: value,
  bold: false,
  italic: false,
  strike: false,
  code: false,
  ...style,
});

const inlines = (value: string) => mrkdwnInlines(value, labels);

describe('mrkdwn', () => {
  it('reads nested styles and code', () => {
    expect(inlines('a *b _c_* ~d~ `*e* &lt;f&gt;`')).toEqual([
      text('a '),
      text('b ', { bold: true }),
      text('c', { bold: true, italic: true }),
      text(' '),
      text('d', { strike: true }),
      text(' '),
      text('*e* <f>', { code: true }),
    ]);
  });

  it.each(['snake_case_name', '2 * 3 * 4', '*bez konca', 'a*b*c', '**', '10:30:45'])(
    'keeps %s as plain text',
    (value) => {
      expect(inlines(value)).toEqual([text(value)]);
    },
  );

  it('does not carry a style over a line break', () => {
    expect(inlines('*a\nb*')).toEqual([text('*a\nb*')]);
  });

  it('reads mentions, links and broadcasts', () => {
    expect(
      inlines(
        '<@U1ALICE> <@U9|bob> <#C1> <#C9|random> <!subteam^S1> <!here> <!date^1^{date}|dnes>',
      ).filter((inline) => inline.type !== 'text' || inline.text.trim() !== ''),
    ).toEqual([
      { type: 'member', memberId: 'U1ALICE', label: 'Alica' },
      { type: 'member', memberId: 'U9', label: 'bob' },
      { type: 'conversation', externalId: 'C1', label: 'general' },
      { type: 'conversation', externalId: 'C9', label: 'random' },
      { type: 'group', label: 'vyvoj' },
      { type: 'broadcast', range: 'here' },
      text(' dnes'),
    ]);
  });

  it('allows only http, https and mailto links', () => {
    expect(inlines('<https://a.test/?x=1&amp;y=2|A &amp; B>')).toEqual([
      { type: 'link', url: 'https://a.test/?x=1&y=2', text: 'A & B' },
    ]);
    expect(inlines('<mailto:a@b.test|mail>')[0]).toMatchObject({ type: 'link' });
    expect(inlines('<javascript:alert(1)|klik>')).toEqual([text('klik')]);
    expect(inlines('<file:///etc/passwd>')).toEqual([text('file:///etc/passwd')]);
  });

  it('decodes an escaped entity once', () => {
    expect(inlines('&amp;lt;!channel&amp;gt;')).toEqual([text('&lt;!channel&gt;')]);
    expect(inlines('&lt;!channel&gt;')).toEqual([text('<!channel>')]);
  });

  it('reads emoji with a skin tone', () => {
    expect(inlines(':wave::skin-tone-3::tada:')).toEqual([
      { type: 'emoji', name: 'wave', skinTone: 3 },
      { type: 'emoji', name: 'tada', skinTone: null },
    ]);
  });

  it('splits code fences and quotes into blocks', () => {
    expect(
      mrkdwnBlocks('úvod\n&gt; citát\n&gt; druhý\n```\na &lt; b\n```\nkoniec', labels),
    ).toEqual([
      { type: 'paragraph', content: [text('úvod')] },
      { type: 'quote', content: [text('citát\ndruhý')] },
      { type: 'code', text: 'a < b' },
      { type: 'paragraph', content: [text('koniec')] },
    ]);
  });

  it.each(['*a '.repeat(14_000), '*a* '.repeat(10_000), '<'.repeat(40_000), ':a'.repeat(20_000)])(
    'stays fast on hostile text %#',
    (value) => {
      const startedAt = Date.now();
      inlines(value);
      expect(Date.now() - startedAt).toBeLessThan(1000);
    },
  );
});

describe('rich_text', () => {
  const richText = (...elements: unknown[]) => ({ type: 'rich_text', elements });
  const section = (...elements: unknown[]) => ({ type: 'rich_text_section', elements });

  it('reads every container and element', () => {
    const blocks = messageBlocks(
      {
        text: 'náhrada',
        attachments: null,
        blocks: [
          richText(
            section(
              { type: 'text', text: 'a <b> &amp;', style: { bold: true } },
              { type: 'user', user_id: 'U1ALICE' },
              { type: 'channel', channel_id: 'C1' },
              { type: 'usergroup', usergroup_id: 'S1' },
              { type: 'broadcast', range: 'channel' },
              { type: 'emoji', name: 'wave::skin-tone-2' },
              { type: 'emoji', name: 'wave', skin_tone: 4 },
              { type: 'link', url: 'https://a.test' },
              { type: 'date', timestamp: 1, format: '{date}', fallback: 'včera' },
              { type: 'canvas' },
            ),
            {
              type: 'rich_text_list',
              style: 'ordered',
              indent: 1,
              elements: [section({ type: 'text', text: 'prvá' })],
            },
            { type: 'rich_text_preformatted', elements: [{ type: 'text', text: 'x < y' }] },
            { type: 'rich_text_quote', elements: [{ type: 'text', text: 'citát' }] },
          ),
        ],
      },
      labels,
    );

    expect(blocks).toEqual([
      {
        type: 'paragraph',
        content: [
          text('a <b> &amp;', { bold: true }),
          { type: 'member', memberId: 'U1ALICE', label: 'Alica' },
          { type: 'conversation', externalId: 'C1', label: 'general' },
          { type: 'group', label: 'vyvoj' },
          { type: 'broadcast', range: 'channel' },
          { type: 'emoji', name: 'wave', skinTone: 2 },
          { type: 'emoji', name: 'wave', skinTone: 4 },
          { type: 'link', url: 'https://a.test', text: 'https://a.test' },
          text('včera'),
        ],
      },
      { type: 'list', ordered: true, indent: 1, items: [[text('prvá')]] },
      { type: 'code', text: 'x < y' },
      { type: 'quote', content: [text('citát')] },
    ]);
    expect(blocks.every((block) => ChatBlockSchema.safeParse(block).success)).toBe(true);
    expect(plainText(blocks)).toContain('1. prvá\nx < y\ncitát');
  });

  it('falls back to the text when a block is unknown or broken', () => {
    for (const blocks of [
      [{ type: 'future_block' }],
      [richText({ type: 'future_container', elements: [] })],
      [null],
      [richText(section({ type: 'text', text: 'časť' })), { type: 'future_block' }],
    ]) {
      expect(messageBlocks({ text: 'náhrada', blocks, attachments: null }, labels)).toEqual([
        { type: 'paragraph', content: [text('náhrada')] },
      ]);
    }
  });

  it('reads the other blocks and attachments', () => {
    expect(
      messageBlocks(
        {
          text: '',
          blocks: [
            { type: 'header', text: { type: 'plain_text', text: 'Nadpis' } },
            { type: 'section', text: { type: 'mrkdwn', text: '*tučné*' } },
            { type: 'divider' },
            { type: 'image', image_url: 'https://a.test/i.png', alt_text: 'graf' },
            { type: 'image', image_url: 'data:text/html,x', alt_text: 'zlý' },
          ],
          attachments: [{ title: 'Odkaz', title_link: 'https://a.test', text: 'popis' }],
        },
        labels,
      ),
    ).toEqual([
      { type: 'paragraph', content: [text('Nadpis', { bold: true })] },
      { type: 'paragraph', content: [text('tučné', { bold: true })] },
      { type: 'divider' },
      { type: 'image', url: 'https://a.test/i.png', alt: 'graf' },
      {
        type: 'quote',
        content: [{ type: 'link', url: 'https://a.test', text: 'Odkaz' }, text('\npopis')],
      },
    ]);
  });
});

describe('outgoing text', () => {
  it.each([
    '<@U1ALICE>',
    '<@W1ALICE>',
    '<#C1ABC>',
    '<#G1ABC>',
    '<!channel>',
    '<!here>',
    '<!everyone>',
  ])('sends the reference %s as a Slack token', (token) => {
    expect(outgoingText(`a < b ${token} & c`)).toBe(`a &lt; b ${token} &amp; c`);
  });

  it.each([
    ['<@channel>', '&lt;@channel&gt;'],
    ['<@C1ABC>', '&lt;@C1ABC&gt;'],
    ['<@u1alice>', '&lt;@u1alice&gt;'],
    ['<@U1>', '&lt;@U1&gt;'],
    ['<#general>', '&lt;#general&gt;'],
    ['<#U1ALICE>', '&lt;#U1ALICE&gt;'],
    ['<#D1ABC>', '&lt;#D1ABC&gt;'],
    ['<@U1ALICE|x>', '&lt;@U1ALICE|x&gt;'],
    ['<#C1ABC|x>', '&lt;#C1ABC|x&gt;'],
    ['<!here|x>', '&lt;!here|x&gt;'],
    ['<!subteam^S1>', '&lt;!subteam^S1&gt;'],
    ['<https://a.test|x>', '&lt;https://a.test|x&gt;'],
  ])('sends the unknown reference %s as text', (typed, sent) => {
    expect(outgoingText(typed)).toBe(sent);
  });

  it.each([
    ['@channel @here @everyone #general', '@channel @here @everyone #general'],
    ['<!channel>', '&lt;!channel&gt;'],
    ['<\\!channel>', '&lt;\\!channel&gt;'],
    ['<@U1ALICE> <#C1ABC>', '&lt;@U1ALICE&gt; &lt;#C1ABC&gt;'],
    ['&lt;!channel&gt;', '&amp;lt;!channel&amp;gt;'],
    ['<<!here>>', '&lt;&lt;!here&gt;&gt;'],
    ['a < b & c > d', 'a &lt; b &amp; c &gt; d'],
  ])('never turns the typed text %s into a mention', (typed, sent) => {
    expect(outgoingText(chatLiteralText(typed))).toBe(sent);
  });
});
