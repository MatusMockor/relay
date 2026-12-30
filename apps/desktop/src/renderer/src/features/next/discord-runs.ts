import { z } from 'zod';
import { runKeyOf } from '../agents/run-key';

const StartedCheckSchema = z.object({
  outcome: z.object({
    status: z.literal('started'),
    environmentId: z.string().min(1),
    threadId: z.string().min(1),
  }),
});

export const discordRunKeys = (checks: readonly unknown[]): ReadonlySet<string> =>
  new Set(
    checks.flatMap((check) => {
      const started = StartedCheckSchema.safeParse(check);
      if (!started.success) {
        return [];
      }
      const { environmentId, threadId } = started.data.outcome;
      return [runKeyOf({ source: 't3', id: `${environmentId}/${threadId}` })];
    }),
  );
