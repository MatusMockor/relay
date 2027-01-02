import { runEventOf } from '../core/run-event';
import { toIso } from '../core/timestamp';
import type { PaperclipActivity } from './paperclip-activity';
import type { PaperclipCard } from './paperclip-schemas';

export const eventOfCard = (
  { sourceKind, subject, activityAt }: PaperclipCard,
  { reviews }: Pick<PaperclipActivity, 'reviews'>,
): string | null => {
  switch (sourceKind) {
    case 'failed_run':
      return runEventOf('run', subject.id);
    case 'approval':
      return runEventOf('approval', subject.id, toIso(activityAt));
    case 'issue_thread_interaction':
      return runEventOf('interaction', subject.id);
    case 'decision':
      return runEventOf('decision', subject.id);
    case 'review':
      return runEventOf('review', subject.id, reviews.get(subject.id ?? ''));
    default:
      return null;
  }
};
