import { parseJsonOrNull } from '@relay/local-runtime';
import { z } from 'zod';
import { type DeskReply, ok, refused } from './desk-reply';
import type { DeskInteraction, DeskIssue } from './paperclip-issue';

export const AnswersSchema = z.object({
  answers: z
    .array(
      z.object({
        questionId: z.string(),
        optionIds: z.array(z.string()),
        otherText: z.string().nullish(),
      }),
    )
    .min(1),
});

const QuestionsSchema = z.object({
  questions: z.array(
    z.object({
      id: z.string(),
      selectionMode: z.enum(['single', 'multi']),
      options: z.array(z.object({ id: z.string() })),
    }),
  ),
});

const RESOLUTIONS: Readonly<Record<string, string>> = {
  accept: 'accepted',
  reject: 'rejected',
  respond: 'answered',
};

const answersFit = ({ payload }: DeskInteraction, raw: string): boolean => {
  const given = AnswersSchema.safeParse(parseJsonOrNull(raw)).data?.answers ?? [];
  const asked = QuestionsSchema.safeParse(payload).data?.questions ?? [];
  return (
    asked.length > 0 &&
    given.length === asked.length &&
    given.every(({ questionId, optionIds }) => {
      const question = asked.find(({ id }) => id === questionId);
      const isKnown = optionIds.every((id) => question?.options.some((option) => option.id === id));
      return isKnown && (question?.selectionMode === 'multi' || optionIds.length <= 1);
    })
  );
};

export const settleInteraction = (
  issue: DeskIssue,
  raw: string,
  [interactionId, action = '']: readonly string[],
): DeskReply => {
  const interaction = issue.interactions.find(({ id }) => id === interactionId);
  const resolution = RESOLUTIONS[action];
  if (interaction === undefined || resolution === undefined) {
    return refused(404, 'Interaction not found');
  }
  if (interaction.status !== 'pending') {
    return refused(409, 'Interaction is already resolved', 'interaction_already_resolved');
  }
  if (action === 'respond' && !answersFit(interaction, raw)) {
    return refused(400, 'Validation error');
  }
  interaction.status = resolution;
  issue.updatedAt = new Date().toISOString();
  return ok(interaction);
};
