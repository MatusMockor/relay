import { openKeyOf } from '../../state/open-item';
import { useUiStore } from '../../state/ui-store';
import { SplitTabs } from './SplitTabs';
import { ThreadNav } from './ThreadNav';
import { ViewTitle } from './ViewTitle';

export function ViewHeading({ starting }: { readonly starting: boolean }) {
  const folder = useUiStore((state) => state.folder);
  const open = useUiStore((state) => openKeyOf(state) !== null);
  if (open) {
    return <ThreadNav />;
  }
  if (folder.kind === 'inbox' || (folder.kind === 'view' && folder.view === 'tasks')) {
    return <SplitTabs />;
  }
  return starting ? null : <ViewTitle />;
}
