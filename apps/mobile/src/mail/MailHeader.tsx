import { Icon } from '@relay/ui';
import { useState } from 'react';
import { useMobileUi } from '../state/mobile-ui-store';
import { AccountControl } from './AccountControl';
import { FolderSheet } from './FolderSheet';
import { MAIL_VIEW_META } from './mail-views';
import { useAccountScope } from './use-account-scope';

export function MailHeader() {
  const view = useMobileUi((state) => state.view);
  const { accounts } = useAccountScope();
  const [open, setOpen] = useState(false);
  return (
    <header className="m-head">
      <h1>
        <button
          type="button"
          className="m-folder"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => {
            setOpen(true);
          }}
        >
          <span>{MAIL_VIEW_META[view].label}</span>
          <Icon name="down" size={18} />
        </button>
      </h1>
      {accounts.length > 1 ? <AccountControl /> : null}
      {open ? (
        <FolderSheet
          onClose={() => {
            setOpen(false);
          }}
        />
      ) : null}
    </header>
  );
}
