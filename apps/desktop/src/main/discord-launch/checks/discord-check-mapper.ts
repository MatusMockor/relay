import type { LaunchHistoryEntry } from '@relay/discord-bridge';
import { type DiscordCheck, DiscordCheckSchema } from '@relay/shared/domain';

export const toDiscordCheck = ({
  choice,
  container,
  createdAt,
  details,
  outcome,
  requestKey,
}: LaunchHistoryEntry): DiscordCheck | null =>
  DiscordCheckSchema.safeParse({
    key: requestKey,
    serverId: container.workspaceId,
    channelId: container.containerId,
    channelName: container.name,
    excerpt: details?.excerpt ?? null,
    action: choice.action,
    project: details?.projectTitle ?? null,
    model: details?.modelLabel ?? null,
    startedAt: createdAt,
    outcome,
  }).data ?? null;
