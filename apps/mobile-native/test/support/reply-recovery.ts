import type { FolderView, ThreadId, ThreadSummary } from '@relay/shared';
import { waitFor } from '@testing-library/react-native';
import { z } from 'zod';
import type { NewJournaledSend } from '../../src/features/compose/journaled-send';
import { draftFor } from './recovery-driver';
import { threadIn } from './send-driver';
import { type SendWorld, SYNC_TIMEOUT } from './send-world';

export const QUESTION = 'Otazka k ponuke';

const ArchiveInputSchema = z.object({ action: z.object({ type: z.literal('archive') }) });

export const isArchive = (input: unknown): boolean => ArchiveInputSchema.safeParse(input).success;

export const questionThread = async (world: SendWorld): Promise<ThreadSummary | undefined> => {
  const thread = await threadIn(world.core, 'inbox', QUESTION);
  expect(thread).toBeDefined();
  return thread;
};

export const replyTo = (
  world: SendWorld,
  threadId: ThreadId,
  replied: Partial<NonNullable<NewJournaledSend['replied']>> = {},
): Partial<NewJournaledSend> => ({
  draft: draftFor(world, { subject: `Re: ${QUESTION}` }),
  subject: `Re: ${QUESTION}`,
  thread: { threadId, origin: 'mail' },
  replied: { threadId, remindAt: null, actedAfter: false, ...replied },
});

export const expectQuestionIn = async (world: SendWorld, view: FolderView): Promise<void> => {
  await waitFor(async () => {
    expect(await threadIn(world.core, view, QUESTION)).toBeDefined();
  }, SYNC_TIMEOUT);
};

export const expectQuestionOnlyIn = async (world: SendWorld, view: FolderView): Promise<void> => {
  await expectQuestionIn(world, view);
  const others = (['inbox', 'archive', 'reminders'] as const).filter((other) => other !== view);
  for (const other of others) {
    expect(await threadIn(world.core, other, QUESTION)).toBeUndefined();
  }
};
