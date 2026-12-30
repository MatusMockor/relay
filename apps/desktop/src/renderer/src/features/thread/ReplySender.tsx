import type { AccountId } from '@relay/shared';
import { AccountSquare, type AnchorRect, Icon } from '@relay/ui';
import { useState } from 'react';
import { AccountMenu } from '../folders/AccountMenu';
import { rectOf } from '../folders/rect';
import { isSenderGone } from '../mail/sender';
import { accountLike, useAccountsModel } from '../mail/use-accounts-model';

export interface ReplySenderProps {
  readonly accountId: AccountId;
  readonly onPick: (id: AccountId) => void;
}

export function ReplySender({ accountId, onPick }: ReplySenderProps) {
  const model = useAccountsModel();
  const [anchor, setAnchor] = useState<AnchorRect | null>(null);
  const account = model.byId.get(accountId);
  const gone = isSenderGone(model, accountId);
  const shown = model.accounts.length > 0 && (model.multi || gone);
  if (!shown) {
    return null;
  }
  return (
    <>
      <button
        type="button"
        className="from"
        aria-label={
          account === undefined
            ? 'Odosielateľ už nie je pripojený. Vybrať účet'
            : `Odosielateľ: ${account.email}. Zmeniť účet`
        }
        onClick={(event) => {
          setAnchor(rectOf(event.currentTarget));
        }}
      >
        {account === undefined ? (
          <Icon name="x" />
        ) : (
          <AccountSquare account={accountLike(account)} small />
        )}
        <span>{account === undefined ? 'Vybrať účet' : `z ${account.email}`}</span>
      </button>
      {anchor === null ? null : (
        <AccountMenu
          anchor={anchor}
          title="Odoslať z účtu"
          accounts={model.accounts}
          current={accountId}
          withAll={false}
          onClose={() => {
            setAnchor(null);
          }}
          onPick={(id) => {
            const picked = model.byId.get(id);
            if (picked !== undefined) {
              onPick(picked.id);
            }
          }}
        />
      )}
    </>
  );
}
