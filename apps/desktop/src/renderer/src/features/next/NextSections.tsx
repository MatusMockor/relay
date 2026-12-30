import type { AccountId, MailAccount } from '@relay/shared';
import type { NextItem, NextSection } from './next-item';
import { SECTION_LABEL } from './next-labels';
import { NextRow } from './NextRow';

export interface NextSectionsProps {
  readonly sections: readonly NextSection[];
  readonly loading: ReadonlySet<string>;
  readonly moreMail: boolean;
  readonly accounts: ReadonlyMap<AccountId, MailAccount>;
  readonly selected: string | null;
  readonly now: Date;
  readonly onSelect: (item: NextItem) => void;
  readonly onOpen: (item: NextItem) => void;
}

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
  const { sections, loading, moreMail, accounts, selected, now, onSelect, onOpen } = props;
  return sections.map(({ id, items }) => {
    const waiting = loading.has(id) && items.length === 0;
    if (items.length === 0 && !waiting) {
      return null;
    }
    const count = `${String(items.length)}${id === 'mail' && moreMail ? '+' : ''}`;
    return (
      <div key={id} role="group" aria-labelledby={`next-section-${id}`} aria-busy={waiting}>
        <div className="nx-head" id={`next-section-${id}`} role="presentation">
          {SECTION_LABEL[id]}
          {waiting ? null : <small>{count}</small>}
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
