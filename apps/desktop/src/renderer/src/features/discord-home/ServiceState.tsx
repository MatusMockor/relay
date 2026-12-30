import { describeError } from '@relay/client';
import { Button } from '@relay/ui';
import { useSetSourceHidden } from '../../data/hooks/use-source-visibility';
import { showToast } from '../../state/toast-store';
import type { LaunchSetup } from './launch-setup';
import { ReadyService } from './ReadyService';

function HiddenLauncher() {
  const visibility = useSetSourceHidden();
  return (
    <div className="dh-service">
      <p>T3 Code je v Relay skrytý, preto služba nebeží.</p>
      <Button
        disabled={visibility.isPending}
        onClick={() => {
          visibility.mutate(
            { source: 't3', hidden: false },
            {
              onError: (error) => {
                showToast(describeError(error));
              },
            },
          );
        }}
      >
        Zobraziť T3 Code
      </Button>
    </div>
  );
}

export function ServiceState({ launch }: { readonly launch: LaunchSetup }) {
  if (launch.kind === 'ready') {
    return <ReadyService launch={launch} />;
  }
  if (launch.kind === 'hidden') {
    return <HiddenLauncher />;
  }
  if (launch.kind === 'failed') {
    return (
      <p className="ts-err" role="alert">
        {describeError(launch.error)}
      </p>
    );
  }
  return (
    <p className="dh-service" role="status">
      {launch.kind === 'loading'
        ? 'Zisťujem stav služby…'
        : 'Kontroly z Discordu spúšťa iba aplikácia Relay pre počítač.'}
    </p>
  );
}
