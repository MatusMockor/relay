import { runEventOf } from '../core/run-event';
import { toIso } from '../core/timestamp';
import type { PaperclipCard } from './paperclip-schemas';

export const eventOfCard = ({ sourceKind, subject, activityAt }: PaperclipCard): string | null => {
  switch (sourceKind) {
    case 'failed_run':
      return runEventOf('run', subject.id);
    case 'approval':
      return runEventOf('approval', subject.id, toIso(activityAt));
    case 'issue_thread_interaction':
      return runEventOf('interaction', subject.id);
    case 'decision':
      return runEventOf('decision', subject.id);
    default:
      return null;
  }
};
