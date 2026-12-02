import type { ThreadSummary } from '@relay/shared';
import { Icon } from '@relay/ui';
import type { SwipeResult } from './swipe/swipe-gesture';
import { useRowSwipe } from './swipe/use-row-swipe';
import { ThreadRow } from './ThreadRow';
import { rowActionLabel, useRowContent } from './use-row-content';

export interface SwipeRowProps {
  readonly thread: ThreadSummary;
  readonly onOpen: () => void;
  readonly onDone: () => void;
  readonly onRemind: () => void;
}

const DONE_LABEL = 'Hotovo';
const REMIND_LABEL = 'Pripomenúť';

export function SwipeRow({ thread, onOpen, onDone, onRemind }: SwipeRowProps) {
  const actions: Readonly<Record<SwipeResult, () => void>> = { done: onDone, remind: onRemind };
  const surface = useRowSwipe((result) => {
    actions[result]();
  });
  const content = useRowContent(thread);
  return (
    <div ref={surface} className="m-swipe">
      <div className="m-swipe-side done" aria-hidden="true">
        <Icon name="check" size={18} />
        <span>{DONE_LABEL}</span>
      </div>
      <div className="m-swipe-side remind" aria-hidden="true">
        <Icon name="clock" size={18} />
        <span>{REMIND_LABEL}</span>
      </div>
      <ThreadRow thread={thread} onOpen={onOpen} />
      <button
        type="button"
        className="m-row-action"
        aria-label={rowActionLabel(DONE_LABEL, content)}
        onClick={onDone}
      >
        {DONE_LABEL}
      </button>
      <button
        type="button"
        className="m-row-action"
        aria-label={rowActionLabel(REMIND_LABEL, content)}
        aria-haspopup="dialog"
        onClick={onRemind}
      >
        {REMIND_LABEL}
      </button>
    </div>
  );
}
