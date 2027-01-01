import { type PaperclipWorkRef, PaperclipWorkRefSchema } from '@relay/shared/domain';
import type { PaperclipCard } from './paperclip-schemas';

export const paperclipWorkOf = (
  companyId: string,
  issueId: string | null | undefined,
): PaperclipWorkRef | null =>
  PaperclipWorkRefSchema.safeParse({ source: 'paperclip', companyId, issueId }).data ?? null;

export const issueIdOfCard = ({ subject, relatedIssue }: PaperclipCard): string | null =>
  (subject.kind === 'issue' ? subject.id : null) ??
  relatedIssue?.id ??
  subject.metadata?.issueId ??
  null;
