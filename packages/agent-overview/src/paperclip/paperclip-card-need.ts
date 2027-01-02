import type { AgentRunNeed } from '@relay/shared/domain';
import { excerptOf } from '../core/text';
import { toIso } from '../core/timestamp';
import { reasonOf } from './paperclip-reasons';
import type { PaperclipCard } from './paperclip-schemas';

type Meaning = Pick<AgentRunNeed, 'kind' | 'text'>;

const URGENT = new Set(['critical', 'high']);

const byDetail = ({ detail }: PaperclipCard): Meaning | null => {
  switch (detail?.kind) {
    case 'questions':
      return { kind: 'question', text: detail.firstQuestionText ?? null };
    case 'plan_approval':
      return { kind: 'confirmation', text: detail.planTitle ?? detail.summaryExcerpt ?? null };
    case 'confirmation':
    case 'checkbox_confirmation':
    case 'item_verdicts':
      return { kind: 'confirmation', text: detail.promptExcerpt ?? null };
    default:
      return null;
  }
};

const bySource = (card: PaperclipCard): Meaning => {
  switch (card.sourceKind) {
    case 'review':
      return { kind: 'review', text: null };
    case 'approval':
      return { kind: 'approval', text: card.detail?.summaryExcerpt ?? null };
    case 'decision':
      return { kind: 'question', text: card.detail?.summaryExcerpt ?? null };
    default:
      return { kind: 'other', text: reasonOf(card) };
  }
};

export const needOf = (card: PaperclipCard): AgentRunNeed => {
  const { kind, text } = byDetail(card) ?? bySource(card);
  return {
    kind,
    text: excerptOf(text),
    expiresAt: card.expiresAt ? toIso(card.expiresAt) : null,
  };
};

const isDueToday = (decideBy: string | null | undefined, now: Date): boolean =>
  decideBy === 'today' ||
  (/^\d{4}-\d{2}-\d{2}$/.test(decideBy ?? '') &&
    (decideBy ?? '') <= now.toISOString().slice(0, 10));

export const isUrgent = ({ severity, decideBy }: PaperclipCard, now: Date): boolean =>
  URGENT.has(severity ?? '') || isDueToday(decideBy, now);
