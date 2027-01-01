import { z } from 'zod';
import type { PaperclipTask } from './paperclip-task';
import type { PaperclipInteraction } from './paperclip-work-schemas';

const SupersedableSchema = z.object({
  supersedeOnUserComment: z.literal(true),
  toolAction: z.unknown().optional(),
});

const SUPERSEDABLE_KINDS = new Set([
  'request_confirmation',
  'request_checkbox_confirmation',
  'request_item_verdicts',
  'ask_user_questions',
]);

const endsWithReply = ({ kind, status, payload }: PaperclipInteraction): boolean => {
  const { data } = SupersedableSchema.safeParse(payload);
  if (status !== 'pending' || data === undefined || !SUPERSEDABLE_KINDS.has(kind)) {
    return false;
  }
  return kind !== 'request_confirmation' || !data.toolAction;
};

export const questionsEndedByReply = ({ issue, interactions }: PaperclipTask): readonly string[] =>
  interactions
    .filter(endsWithReply)
    .filter(({ kind }) => kind !== 'ask_user_questions' || !issue.conversationAgentId)
    .map(({ id }) => id)
    .sort();
