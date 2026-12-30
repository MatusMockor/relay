import type { DiscordCheck } from '@relay/shared';

export const ENVIRONMENT = 'env-1';
export const SERVER = '123456789012345678';
export const CHANNEL = '876543210987654321';

export const threadUrl = (threadId: string): string =>
  `https://t3.example.test/threads/${ENVIRONMENT}/${threadId}`;

export const startedCheck = (
  threadId: string,
  input: Partial<DiscordCheck> = {},
): DiscordCheck => ({
  key: threadId,
  serverId: SERVER,
  channelId: CHANNEL,
  channelName: 'opravy',
  excerpt: `Správa ${threadId}`,
  action: 'check',
  project: 'relay',
  model: 'Codex - GPT',
  startedAt: '2026-12-29T09:00:00.000Z',
  outcome: {
    status: 'started',
    environmentId: ENVIRONMENT,
    threadId,
    url: threadUrl(threadId),
  },
  ...input,
});

export const failedCheck = (
  key: string,
  outcome: Partial<Extract<DiscordCheck['outcome'], { status: 'failed' }>> = {},
  input: Partial<DiscordCheck> = {},
): DiscordCheck =>
  startedCheck(key, {
    outcome: { status: 'failed', reason: 'machine-offline', detail: '', ...outcome },
    ...input,
  });
