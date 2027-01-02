import type { AgentSourceKind } from '@relay/shared';
import { Button } from '@relay/ui';
import { SOURCE_NAME } from '../../agents/source-meta';
import { openSourceSetup } from '../../connect/source-connection';
import type { Availability } from './source-availability';

export interface ConnectActionProps {
  readonly source: AgentSourceKind;
  readonly availability: Availability;
  readonly checking: boolean;
  readonly onRetry: () => void;
}

export function ConnectAction({ source, availability, checking, onRetry }: ConnectActionProps) {
  if (availability.kind === 'offline') {
    return (
      <Button variant="primary" disabled={checking} onClick={onRetry}>
        {checking ? 'Overujem…' : 'Skúsiť znova'}
      </Button>
    );
  }
  const name = SOURCE_NAME[source];
  return (
    <Button
      variant="primary"
      onClick={() => {
        openSourceSetup(source);
      }}
    >
      {availability.kind === 'signIn' ? `Prihlásiť ${name}` : `Pripojiť ${name}`}
    </Button>
  );
}
