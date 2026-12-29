import { MAIN_TAB_LABEL, splitsInScope } from '@relay/client';
import { useChatEnabled, useSplits, useThreadList } from '@relay/client/react';
import type { SplitEntry, SplitId } from '@relay/shared';
import { type Folder, VIEW_META } from '../../state/folders';
import { useUiStore } from '../../state/ui-store';
import { selectFolder } from '../mail/navigation';
import { splitGKey } from './split-keys';

interface TabProps {
  readonly label: string;
  readonly folder: Folder;
  readonly active: boolean;
  readonly hint: string;
  readonly splitId?: SplitId;
  readonly view?: 'inbox' | 'tasks';
}

function SplitTab({ label, folder, active, hint, splitId, view = 'inbox' }: TabProps) {
  const scope = useUiStore((state) => state.scope);
  const list = useThreadList({ view, splitId, accountId: scope === 'all' ? undefined : scope });
  const items = list.data?.items ?? [];
  const unread = items.filter((thread) => thread.unread).length;
  if (!active && items.length === 0) {
    return null;
  }
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      className={`a-tab${active ? ' on' : ''}`}
      title={hint}
      onClick={() => {
        selectFolder(folder);
      }}
    >
      {label}
      {unread > 0 ? <b>{unread}</b> : null}
    </button>
  );
}

const splitHint = (split: SplitEntry, unified: boolean): string => {
  const key = splitGKey(split, unified);
  return key === null ? `Prejsť na ${split.name}` : `Prejsť na ${split.name} (G ${key})`;
};

export function SplitTabs() {
  const folder = useUiStore((state) => state.folder);
  const scope = useUiStore((state) => state.scope);
  const unified = useChatEnabled();
  const splits = splitsInScope(useSplits().data ?? [], scope);
  const isMain = folder.kind === 'inbox' && folder.splitId === null;
  const isTasks = folder.kind === 'view' && folder.view === 'tasks';
  return (
    <nav className="a-tabs" aria-label="Splity" role="tablist">
      <SplitTab
        label={MAIN_TAB_LABEL}
        folder={{ kind: 'inbox', splitId: null }}
        active={isMain}
        hint="Prejsť na Dôležité (G I)"
      />
      <SplitTab
        label={VIEW_META.tasks.label}
        folder={{ kind: 'view', view: 'tasks' }}
        active={isTasks}
        hint={`${VIEW_META.tasks.sub ?? VIEW_META.tasks.label} (G U)`}
        view="tasks"
      />
      {splits.map((split) => (
        <SplitTab
          key={split.id}
          label={split.name}
          splitId={split.id}
          folder={{ kind: 'inbox', splitId: split.id }}
          active={folder.kind === 'inbox' && folder.splitId === split.id}
          hint={splitHint(split, unified)}
        />
      ))}
    </nav>
  );
}
