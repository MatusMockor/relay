import type { DiscordShortcut } from '@relay/shared';
import { useState } from 'react';
import { useDiscordShortcuts } from '../../data/hooks/use-discord-shortcuts';
import { useDiscordCheckList } from '../discord-checks/use-discord-checks';
import { ChecksSection } from './ChecksSection';
import { isLaunchMissing, type LaunchSetup } from './launch-setup';
import { NothingSetUp } from './NothingSetUp';
import { ShortcutSection } from './ShortcutSection';
import { ShortcutSheet } from './ShortcutSheet';

type Editing = { readonly shortcut: DiscordShortcut | null } | null;

export function DiscordPage({ launch }: { readonly launch: LaunchSetup }) {
  const shortcuts = useDiscordShortcuts();
  const list = useDiscordCheckList();
  const [editing, setEditing] = useState<Editing>(null);
  const isEmpty =
    shortcuts.length === 0 &&
    list.checks.length === 0 &&
    list.error === null &&
    isLaunchMissing(launch);
  if (shortcuts.length === 0 && launch.kind === 'loading') {
    return <div className="a-list" role="region" aria-label="Discord" aria-busy="true" />;
  }
  const add = () => {
    setEditing({ shortcut: null });
  };
  return (
    <div className="a-list" role="region" aria-label="Discord">
      <div className="dh">
        <h1>Discord</h1>
        {isEmpty ? (
          <NothingSetUp offersChecks={launch.kind === 'ready'} onAdd={add} />
        ) : (
          <>
            <p>Relay nečíta správy ani nepočíta neprečítané správy.</p>
            <ShortcutSection
              shortcuts={shortcuts}
              onAdd={add}
              onEdit={(shortcut) => {
                setEditing({ shortcut });
              }}
            />
            <ChecksSection launch={launch} list={list} shortcuts={shortcuts} />
          </>
        )}
      </div>
      {editing === null ? null : (
        <ShortcutSheet
          shortcut={editing.shortcut}
          shortcuts={shortcuts}
          onClose={() => {
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}
