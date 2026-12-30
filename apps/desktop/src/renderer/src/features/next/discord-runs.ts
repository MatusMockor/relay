import type { DiscordCheck } from '@relay/shared';
import { runKeyOf } from '../agents/run-key';

export const discordRunKeys = (checks: readonly DiscordCheck[]): ReadonlySet<string> =>
  new Set(
    checks.flatMap(({ outcome }) =>
      outcome.status === 'started'
        ? [runKeyOf({ source: 't3', id: `${outcome.environmentId}/${outcome.threadId}` })]
        : [],
    ),
  );
