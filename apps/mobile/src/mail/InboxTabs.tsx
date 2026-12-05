import { type AccountScope, MAIN_TAB_LABEL, plural } from '@relay/client';
import { mailListParams } from '@relay/client/mobile';
import { useThreadList } from '@relay/client/react';
import type { SplitEntry, SplitId } from '@relay/shared';
import { useMobileUi } from '../state/mobile-ui-store';

interface InboxTabProps {
  readonly label: string;
  readonly scope: AccountScope;
  readonly splitId: SplitId | null;
  readonly selected: boolean;
}

const unreadText = (count: number): string =>
  `${String(count)} ${plural(count, 'neprečítaná', 'neprečítané', 'neprečítaných')}`;

function InboxTab({ label, scope, splitId, selected }: InboxTabProps) {
  const selectSplit = useMobileUi((state) => state.selectSplit);
  const list = useThreadList(mailListParams({ view: 'inbox', scope, splitId }));
  const items = list.data?.items ?? [];
  const unread = items.filter((thread) => thread.unread).length;
  const pinned = selected || splitId === null || list.isLoadingError;
  if (!pinned && items.length === 0) {
    return null;
  }
  return (
    <button
      type="button"
      className="m-split"
      aria-pressed={selected}
      aria-label={unread === 0 ? label : `${label}, ${unreadText(unread)}`}
      onClick={() => {
        selectSplit(splitId);
      }}
    >
      <span>{label}</span>
      {unread === 0 ? null : <b>{unread}</b>}
    </button>
  );
}

export interface InboxTabsProps {
  readonly scope: AccountScope;
  readonly splits: readonly SplitEntry[];
  readonly selected: SplitId | null;
}

export function InboxTabs({ scope, splits, selected }: InboxTabsProps) {
  return (
    <div key={scope} className="m-splits" role="group" aria-label="Záložky doručenej pošty">
      <InboxTab label={MAIN_TAB_LABEL} scope={scope} splitId={null} selected={selected === null} />
      {splits.map(({ id, name }) => (
        <InboxTab key={id} label={name} scope={scope} splitId={id} selected={selected === id} />
      ))}
    </div>
  );
}
