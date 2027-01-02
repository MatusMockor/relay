import type { AccountId, AgentRun, MailAccount } from '@relay/shared';
import { PostponedToggle } from '../agents/postponed/PostponedToggle';
import { SeriesButton } from '../agents/SeriesButton';
import type { NextItem, NextSection } from './next-item';
import { SECTION_LABEL } from './next-labels';
import { NextRow } from './NextRow';

export interface NextSectionsProps {
  readonly sections: readonly NextSection[];
  readonly loading: ReadonlySet<string>;
  readonly postponed: number;
  readonly moreMail: boolean;
  readonly accounts: ReadonlyMap<AccountId, MailAccount>;
  readonly selected: string | null;
  readonly now: Date;
  readonly onSelect: (item: NextItem) => void;
  readonly onOpen: (item: NextItem) => void;
}

const runsOf = (items: readonly NextItem[]): readonly AgentRun[] =>
  items.flatMap((item) => (item.kind === 'run' ? [item.run] : []));

function LoadingRow() {
  return (
    <div className="nx-row nx-wait" aria-hidden="true">
      <span className="nx-tile" />
      <span className="nx-text">
        <i />
        <i />
      </span>
    </div>
  );
}

export function NextSections(props: NextSectionsProps) {
  const { sections, loading, postponed, moreMail, accounts, selected, now, onSelect, onOpen } =
    props;
  return sections.map(({ id, items }) => {
    const waiting = loading.has(id) && items.length === 0;
    const isPostponed = id === 'postponed' && postponed > 0;
    if (items.length === 0 && !waiting && !isPostponed) {
      return null;
    }
    const count = `${String(items.length)}${id === 'mail' && moreMail ? '+' : ''}`;
    return (
      <div key={id} role="group" aria-labelledby={`next-section-${id}`} aria-busy={waiting}>
        <div className="nx-head" id={`next-section-${id}`} role="presentation">
          {isPostponed ? <PostponedToggle count={postponed} /> : SECTION_LABEL[id]}
          {waiting || isPostponed ? null : <small>{count}</small>}
          {id === 'attention' ? <SeriesButton runs={runsOf(items)} /> : null}
        </div>
        {waiting ? <LoadingRow /> : null}
        {items.map((item) => (
          <NextRow
            key={item.key}
            item={item}
            account={item.kind === 'mail' ? accounts.get(item.thread.accountId) : undefined}
            selected={item.key === selected}
            now={now}
            onSelect={onSelect}
            onOpen={onOpen}
          />
        ))}
      </div>
    );
  });
}
