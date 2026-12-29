import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DEVICE_SETTINGS,
  DeviceSettingsSchema,
  DiscordShortcutSchema,
  mergeDiscordSettings,
  parseDiscordLink,
} from '../src/domain';

const SERVER = '123456789012345678';
const CHANNEL = '223456789012345678';
const SHORTCUT = { id: 'komunita', serverId: SERVER, channelId: null, label: 'Komunita' };

describe('discord shortcuts', () => {
  it.each([
    [`https://discord.com/channels/${SERVER}`, { serverId: SERVER, channelId: null }],
    [`https://discord.com/channels/${SERVER}/`, { serverId: SERVER, channelId: null }],
    [
      ` https://discord.com/channels/${SERVER}/${CHANNEL} `,
      { serverId: SERVER, channelId: CHANNEL },
    ],
    [
      `https://discord.com/channels/${SERVER}/${CHANNEL}/323456789012345678`,
      { serverId: SERVER, channelId: CHANNEL },
    ],
    [
      `https://ptb.discord.com/channels/${SERVER}/${CHANNEL}`,
      { serverId: SERVER, channelId: CHANNEL },
    ],
  ])('reads %s', (link, target) => {
    expect(parseDiscordLink(link)).toEqual(target);
  });

  it.each([
    '',
    SERVER,
    `http://discord.com/channels/${SERVER}`,
    `https://discord.com.example.com/channels/${SERVER}`,
    `https://example.com/https://discord.com/channels/${SERVER}`,
    `https://discord.com/channels/@me/${CHANNEL}`,
    `https://discord.com/channels/${SERVER}/novinky`,
    `https://discord.com/invite/${SERVER}`,
  ])('refuses %s', (link) => {
    expect(parseDiscordLink(link)).toBeNull();
  });

  it('trims the label and refuses unsafe identifiers', () => {
    expect(DiscordShortcutSchema.parse({ ...SHORTCUT, label: ' Komunita ' }).label).toBe(
      'Komunita',
    );
    expect(DiscordShortcutSchema.safeParse({ ...SHORTCUT, label: '  ' }).success).toBe(false);
    expect(DiscordShortcutSchema.safeParse({ ...SHORTCUT, id: '../x' }).success).toBe(false);
    expect(DiscordShortcutSchema.safeParse({ ...SHORTCUT, serverId: '12' }).success).toBe(false);
  });

  it('fills defaults for settings saved before Discord existed', () => {
    const { discord: _discord, ...legacy } = DEFAULT_DEVICE_SETTINGS;

    expect(DeviceSettingsSchema.parse(legacy).discord).toEqual({
      shortcuts: [],
      notifications: false,
    });
  });

  it('merges each field on its own', () => {
    const current = { shortcuts: [SHORTCUT], notifications: true };

    expect(mergeDiscordSettings(current, undefined)).toEqual(current);
    expect(mergeDiscordSettings(current, { notifications: false })).toEqual({
      shortcuts: [SHORTCUT],
      notifications: false,
    });
    expect(mergeDiscordSettings(current, { shortcuts: [] })).toEqual({
      shortcuts: [],
      notifications: true,
    });
  });

  it('allows at most fifty shortcuts', () => {
    const shortcuts = Array.from({ length: 51 }, (_, index) => ({
      ...SHORTCUT,
      id: `s${String(index)}`,
    }));

    expect(
      DeviceSettingsSchema.safeParse({
        ...DEFAULT_DEVICE_SETTINGS,
        discord: { shortcuts, notifications: false },
      }).success,
    ).toBe(false);
  });
});
