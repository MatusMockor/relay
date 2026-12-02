import { groupByPriorityOf, plural } from '@relay/client';
import { activeTaskPriority, type ThreadSummary } from '@relay/shared';
import { PriorityIcon } from '@relay/ui';
import { useId } from 'react';
import type { RenderItems } from '../mail/ThreadRows';

export interface PriorityListsProps {
  readonly threads: readonly ThreadSummary[];
  readonly renderItems: RenderItems;
}

const threadCount = (count: number): string =>
  `${String(count)} ${plural(count, 'konverzácia', 'konverzácie', 'konverzácií')}`;

export function PriorityLists({ threads, renderItems }: PriorityListsProps) {
  const id = useId();
  return groupByPriorityOf(threads, activeTaskPriority).map(({ priority, label, items }) => {
    const titleId = `${id}-${priority}`;
    return (
      <div key={priority} className="m-group">
        <h2
          id={titleId}
          className="m-group-title"
          aria-label={`${label}, ${threadCount(items.length)}`}
        >
          <PriorityIcon priority={priority} />
          <span>{label}</span>
          <small aria-hidden="true">{items.length}</small>
        </h2>
        <ul role="list" aria-labelledby={titleId}>
          {renderItems(items)}
        </ul>
      </div>
    );
  });
}
