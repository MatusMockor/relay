import { type PaperclipWorkRef, PaperclipWorkRefSchema } from '@relay/shared/domain';
import type { PaperclipCard } from './paperclip-schemas';

export const paperclipWorkOf = (
  companyId: string,
  issueId: string | null | undefined,
): PaperclipWorkRef | null =>
  PaperclipWorkRefSchema.safeParse({ source: 'paperclip', companyId, issueId }).data ?? null;

type CardIssue = Pick<PaperclipCard['subject'], 'id' | 'title' | 'identifier'>;

export const issueOfCard = ({ subject, relatedIssue }: PaperclipCard): CardIssue | null =>
  subject.kind === 'issue' && subject.id ? subject : (relatedIssue ?? null);

export const issueIdOfCard = (card: PaperclipCard): string | null =>
  issueOfCard(card)?.id ?? card.subject.metadata?.issueId ?? null;
