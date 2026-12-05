import type { AccountScope } from '@relay/client';
import { accountLabel, ALL_ACCOUNTS_LABEL } from '@relay/client/mobile';
import { AccountSquare } from '@relay/ui';
import { Sheet } from '../shell/Sheet';
import { useMobileUi } from '../state/mobile-ui-store';
import { accountLike } from './account-display';
import { AccountSquares } from './AccountSquares';
import { SheetChoice } from './SheetChoice';
import { useAccountScope } from './use-account-scope';

export function AccountSheet({ onClose }: { readonly onClose: () => void }) {
  const { accounts, current } = useAccountScope();
  const selectScope = useMobileUi((state) => state.selectScope);
  const selected = current?.id ?? 'all';
  const choose = (scope: AccountScope) => {
    if (scope !== selected) {
      selectScope(scope);
    }
    onClose();
  };
  return (
    <Sheet title="Účet" onClose={onClose}>
      <SheetChoice
        icon={<AccountSquares accounts={accounts} />}
        label={ALL_ACCOUNTS_LABEL}
        selected={selected === 'all'}
        onSelect={() => {
          choose('all');
        }}
      />
      {accounts.map((account) => (
        <SheetChoice
          key={account.id}
          icon={<AccountSquare account={accountLike(account)} />}
          label={accountLabel(account, accounts)}
          selected={selected === account.id}
          onSelect={() => {
            choose(account.id);
          }}
        />
      ))}
    </Sheet>
  );
}
