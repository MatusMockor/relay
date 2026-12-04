import { accountLabel, ALL_ACCOUNTS_LABEL } from '@relay/client/mobile';
import { Icon } from '@relay/ui';
import { useState } from 'react';
import { AccountSheet } from './AccountSheet';
import { AccountSquares } from './AccountSquares';
import { useAccountScope } from './use-account-scope';

export function AccountControl() {
  const { accounts, current } = useAccountScope();
  const [open, setOpen] = useState(false);
  const label = current === null ? ALL_ACCOUNTS_LABEL : accountLabel(current, accounts);
  return (
    <>
      <button
        type="button"
        className="m-account"
        aria-label={`Účet: ${label}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setOpen(true);
        }}
      >
        <AccountSquares accounts={current === null ? accounts : [current]} />
        <Icon name="down" size={14} />
      </button>
      {open ? (
        <AccountSheet
          onClose={() => {
            setOpen(false);
          }}
        />
      ) : null}
    </>
  );
}
