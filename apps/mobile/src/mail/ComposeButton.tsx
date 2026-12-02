import { Icon } from '@relay/ui';
import { newMailSession } from '../compose/composer-session';
import { useMobileUi } from '../state/mobile-ui-store';
import { useAccountScope } from './use-account-scope';

export function ComposeButton() {
  const { current, primary } = useAccountScope();
  const openComposer = useMobileUi((state) => state.openComposer);
  const account = current ?? primary;
  if (account === null) {
    return null;
  }
  return (
    <button
      type="button"
      className="m-compose"
      aria-label="Napísať mail"
      onClick={() => {
        openComposer(newMailSession(account));
      }}
    >
      <Icon name="pen" size={24} strokeWidth={1.5} />
    </button>
  );
}
