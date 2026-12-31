import { useLabels } from '@relay/client/react';
import { FolderIcon, Kbd } from '@relay/ui';
import { MOD } from '../../lib/platform-keys';
import { composeOverlay } from '../../state/compose-overlay';
import { setUi, useUiStore } from '../../state/ui-store';
import { AccountFolders } from './AccountFolders';
import { AccountSwitcher } from './AccountSwitcher';
import { SystemFolders } from './SystemFolders';

function ComposeButton() {
  return (
    <button
      type="button"
      className="compose"
      onClick={() => {
        setUi({ overlay: composeOverlay({}) });
      }}
    >
      <FolderIcon name="pen" />
      Napísať
      <Kbd keys={[`${MOD}N`]} />
    </button>
  );
}

export function MailTree() {
  const scope = useUiStore((state) => state.scope);
  const labels = (useLabels().data ?? []).filter(
    (label) => scope === 'all' || label.accountId === scope,
  );
  return (
    <>
      <div className="fold-mail-top">
        <AccountSwitcher />
        <ComposeButton />
      </div>
      <div className="fold-tree">
        <div className="fold-tree-in">
          <SystemFolders />
          <AccountFolders labels={labels} />
        </div>
      </div>
    </>
  );
}
