import { type ComposerProblem, type ComposerSession, outgoingDraft } from '@relay/client/mobile';
import { DraftContentSchema } from '@relay/shared';
import { RECIPIENT_UNUSABLE, SUBJECT_TOO_LONG } from './send-texts';

export interface SubjectProblem {
  readonly field: 'subject';
  readonly message: string;
}

export type FieldIssue = ComposerProblem | SubjectProblem;

export const outgoingProblemOf = (session: ComposerSession): FieldIssue | null => {
  const parsed = DraftContentSchema.safeParse(outgoingDraft(session));
  if (parsed.success) {
    return null;
  }
  if (parsed.error.issues.some(({ path }) => path[0] === 'subject')) {
    return { field: 'subject', message: SUBJECT_TOO_LONG };
  }
  return { field: 'recipients', message: RECIPIENT_UNUSABLE };
};
