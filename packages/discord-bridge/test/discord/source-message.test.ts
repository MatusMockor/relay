import { describe, expect, it } from 'vitest';
import { isDiscordAttachmentUrl } from '../../src/discord';
import { MessageSchema } from '../../src/discord/interaction/interaction-schema';
import {
  preferenceContainerId,
  toSourceContainer,
} from '../../src/discord/source/source-container';
import { toSourceMessage } from '../../src/discord/source/source-message';
import { discordMessage } from './support/interactions';

const map = (raw: Record<string, unknown>, guildId: string | null = '1') =>
  toSourceMessage(guildId, '2', MessageSchema.parse(raw));

const attachment = (url: string, overrides: Record<string, unknown> = {}) => ({
  id: '9',
  filename: 'obr.png',
  content_type: 'image/png',
  size: 10,
  url,
  ...overrides,
});

describe('Discord message mapping', () => {
  it('maps the message with its jump link', () => {
    expect(map(discordMessage('3', 'text'))).toEqual({
      id: '3',
      author: 'Ian',
      sentAt: '2026-12-29T10:00:00.744Z',
      text: 'text',
      url: 'https://discord.com/channels/1/2/3',
      repliedTo: null,
      attachments: [],
    });
  });

  it('uses the username without a display name and @me in a DM', () => {
    const mapped = map(
      discordMessage('3', 'x', { author: { username: 'hook', global_name: null } }),
      null,
    );

    expect(mapped.author).toBe('hook');
    expect(mapped.url).toBe('https://discord.com/channels/@me/2/3');
  });

  it('maps a reply, including one with unavailable content', () => {
    const reply = (referenced: unknown) =>
      map(discordMessage('3', 'áno', { referenced_message: referenced })).repliedTo;

    expect(reply(discordMessage('1', 'platí to?'))).toEqual({ author: 'Ian', text: 'platí to?' });
    expect(reply(discordMessage('1', ''))).toEqual({ author: 'Ian', text: '' });
    expect(reply(null)).toBeNull();
    expect(reply(undefined)).toBeNull();
  });

  it('keeps attachments only from the Discord CDN over https', () => {
    const mapped = map(
      discordMessage('3', '', {
        attachments: [
          attachment('https://cdn.discordapp.com/attachments/1/2/obr.png?ex=1'),
          attachment('https://media.discordapp.net/a', { filename: 'a', content_type: undefined }),
          attachment('https://cdn.discordapp.com.evil.test/a'),
        ],
      }),
    );

    expect(mapped.attachments).toEqual([
      {
        name: 'obr.png',
        mimeType: 'image/png',
        sizeBytes: 10,
        url: 'https://cdn.discordapp.com/attachments/1/2/obr.png?ex=1',
      },
      {
        name: 'a',
        mimeType: 'application/octet-stream',
        sizeBytes: 10,
        url: 'https://media.discordapp.net/a',
      },
    ]);
  });

  it.each([
    'http://cdn.discordapp.com/a',
    'https://cdn.discordapp.com:8443/a',
    'https://user:pass@cdn.discordapp.com/a',
    'https://discord.com/a',
    'https://127.0.0.1/a',
    'nonsense',
  ])('refuses the attachment address %s', (url) => {
    expect(isDiscordAttachmentUrl(url)).toBe(false);
  });

  it('reads forwarded messages and bot embeds, but not link previews', () => {
    const mapped = map(
      discordMessage('3', 'pozri', {
        embeds: [
          { type: 'rich', title: 'Chyba', fields: [{ name: 'Súbor', value: 'a.ts' }] },
          { type: 'link', title: 'náhľad odkazu' },
        ],
        message_snapshots: [
          {
            message: {
              content: 'pôvodná',
              attachments: [attachment('https://cdn.discordapp.com/f')],
              embeds: [],
            },
          },
        ],
      }),
    );

    expect(mapped.text).toBe('pozri\nChyba\nSúbor: a.ts\nPreposlaná správa:\npôvodná');
    expect(mapped.attachments).toHaveLength(1);
  });

  it('reads the text of a message built from components', () => {
    const container = {
      type: 17,
      components: [
        { type: 9, components: [{ type: 10, content: 'Nasadenie zlyhalo' }], accessory: {} },
        { type: 14 },
        { type: 10, content: 'v kroku build' },
      ],
    };

    expect(map(discordMessage('3', '', { components: [container] })).text).toBe(
      'Nasadenie zlyhalo\nv kroku build',
    );
  });

  it('describes channels, threads and private conversations', () => {
    const channel = { id: '2', type: 0, name: 'general', parent_id: '8' };
    const thread = { id: '5', type: 11, name: 'vlákno', parent_id: '2' };

    expect(toSourceContainer('1', channel)).toEqual({
      kind: 'discord',
      workspaceId: '1',
      containerId: '2',
      name: 'general',
      url: 'https://discord.com/channels/1/2',
    });
    expect(toSourceContainer(null, { id: '6', type: 1 })).toMatchObject({
      workspaceId: null,
      name: 'Súkromná správa',
      url: 'https://discord.com/channels/@me/6',
    });
    expect(toSourceContainer(null, { id: '7', type: 3 }).name).toBe('Skupinová správa');
    expect(preferenceContainerId(channel)).toBe('2');
    expect(preferenceContainerId(thread)).toBe('2');
  });
});
