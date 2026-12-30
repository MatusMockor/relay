import { accountCount } from '@relay/client';
import { cx } from '@relay/ui';
import { INBOX } from '../../state/folders';
import { useUiStore } from '../../state/ui-store';
import { SourceLogo } from '../connect/SourceLogo';
import { selectFolder } from '../mail/navigation';
import { useAccountsModel } from '../mail/use-accounts-model';
import { SOURCE_LABEL } from '../sources/source-names';
import { MailTree } from './MailTree';
import { isMailOpen } from './open-source';
import { SetupRow } from './SetupRow';
import { SidebarRow } from './SidebarRow';
import { SourceNote } from './SourceNote';
import type { SourceMenu } from './use-source-menu';
import type { SourceState } from './use-source-states';

interface MailSourceProps {
  readonly state: SourceState;
  readonly menu: SourceMenu;
}

function MailRow({ open, menu }: { readonly open: boolean; readonly menu: SourceMenu }) {
  const count = accountCount(useAccountsModel().accounts.length);
  return (
    <SidebarRow
      icon={<SourceLogo source="mail" />}
      label={SOURCE_LABEL.mail}
      title={`${SOURCE_LABEL.mail}, ${count}`}
      within={open}
      expanded={open}
      tail={<SourceNote text={count} open={open} />}
      onOpen={() => {
        selectFolder(INBOX);
      }}
      onMenu={menu('mail')}
    />
  );
}

export function MailSource({ state, menu }: MailSourceProps) {
  const opened = useUiStore((ui) => isMailOpen(ui.folder));
  if (state === 'hidden') {
    return null;
  }
  const connected = state === 'connected';
  const open = connected && opened;
  return (
    <div className={cx('fold-mail', open && 'open')}>
      <hr className="fold-sep" />
      {connected ? (
        <MailRow open={open} menu={menu} />
      ) : (
        <SetupRow source="mail" state={state} menu={menu} />
      )}
      {open ? <MailTree /> : null}
    </div>
  );
}
