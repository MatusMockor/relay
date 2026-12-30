import { accountCount } from '@relay/client';
import { AccountSquare, Icon } from '@relay/ui';
import { setUi } from '../../state/ui-store';
import { accountLike, useAccountsModel } from '../mail/use-accounts-model';
import { rectOf } from './rect';

export function AccountSwitcher() {
  const { accounts, current } = useAccountsModel();
  const name = current?.displayName ?? 'Všetky účty';
  const sub = current?.email ?? accountCount(accounts.length);
  return (
    <button
      type="button"
      className="acct-btn"
      aria-haspopup="menu"
      aria-label={`Účet: ${name}. Prepnúť účet`}
      title={`${name}, ${sub}`}
      onClick={(event) => {
        setUi({ overlay: { kind: 'accounts', anchor: rectOf(event.currentTarget) } });
      }}
    >
      <AccountSquare
        account={current === null ? null : accountLike(current)}
        all={accounts.map(accountLike)}
      />
      <span className="t">
        <b>{name}</b>
        <small>{sub}</small>
      </span>
      <Icon name="down" />
    </button>
  );
}
