import { useSplits } from '@relay/client/react';
import { viewOf } from '../../state/folders';
import { useUiStore } from '../../state/ui-store';
import type { useScopedSyncState } from '../mail/use-scoped-sync-state';
import { EmptyFolder, EmptySource, InboxZero, InitialSyncState, NoHits } from './EmptyState';

export function ListEmpty({ sync }: { readonly sync: ReturnType<typeof useScopedSyncState> }) {
  const folder = useUiStore((state) => state.folder);
  const query = useUiStore((state) => state.query);
  const splits = useSplits();
  if (query.trim() !== '') {
    return <NoHits query={query} />;
  }
  if (folder.kind === 'chatWorkspace') {
    return (
      <EmptySource
        title="Žiadne konverzácie"
        text="Vyber v Nastaveniach, ktoré konverzácie zo Slacku sa majú zobrazovať."
      />
    );
  }
  if (sync.isInitialSync && sync.banner !== null) {
    return (
      <InitialSyncState
        accountName={sync.accountName}
        text={sync.banner.text}
        ratio={sync.banner.ratio}
      />
    );
  }
  if (folder.kind === 'unified') {
    return (
      <EmptySource title="Žiadne správy" text="Nové maily a správy zo Slacku sa zobrazia tu." />
    );
  }
  if (folder.kind === 'inbox') {
    return (
      <InboxZero
        splitName={splits.data?.find((split) => split.id === folder.splitId)?.name ?? null}
      />
    );
  }
  return <EmptyFolder view={viewOf(folder)} />;
}
