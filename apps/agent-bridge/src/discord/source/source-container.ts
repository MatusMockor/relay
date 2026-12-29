import { ChannelType } from '@discordjs/core';
import type { SourceContainer } from '@relay/agent-launch';
import type { DiscordChannel } from '../interaction/interaction-schema';

const THREAD_TYPES: ReadonlySet<number> = new Set([
  ChannelType.AnnouncementThread,
  ChannelType.PublicThread,
  ChannelType.PrivateThread,
]);

const PRIVATE_NAMES: ReadonlyMap<number, string> = new Map([
  [ChannelType.DM, 'Súkromná správa'],
  [ChannelType.GroupDM, 'Skupinová správa'],
]);

export const channelUrl = (guildId: string | null, channelId: string): string =>
  `https://discord.com/channels/${guildId ?? '@me'}/${channelId}`;

export const messageUrl = (guildId: string | null, channelId: string, messageId: string): string =>
  `${channelUrl(guildId, channelId)}/${messageId}`;

const channelName = ({ name, type }: DiscordChannel): string | null => {
  if (name !== undefined && name !== null && name !== '') {
    return name;
  }
  return PRIVATE_NAMES.get(type) ?? null;
};

export const toSourceContainer = (
  guildId: string | null,
  channel: DiscordChannel,
): SourceContainer => ({
  kind: 'discord',
  workspaceId: guildId,
  containerId: channel.id,
  name: channelName(channel),
  url: channelUrl(guildId, channel.id),
});

export const preferenceContainerId = (channel: DiscordChannel): string => {
  if (!THREAD_TYPES.has(channel.type)) {
    return channel.id;
  }
  return channel.parent_id ?? channel.id;
};
