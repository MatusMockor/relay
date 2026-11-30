import type { MailAccount } from '@relay/shared';
import { AccountSquare } from '@relay/ui';
import { accountLike } from './account-display';

const MAX_SQUARES = 3;

export function AccountSquares({ accounts }: { readonly accounts: readonly MailAccount[] }) {
  return (
    <span className="m-squares">
      {accounts.slice(0, MAX_SQUARES).map((account) => (
        <AccountSquare key={account.id} account={accountLike(account)} />
      ))}
    </span>
  );
}
