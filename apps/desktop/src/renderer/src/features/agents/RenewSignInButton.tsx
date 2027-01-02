import type { AgentSourceKind } from '@relay/shared';
import { Button } from '@relay/ui';
import { SOURCE_NAME } from './source-meta';

export interface RenewSignInButtonProps {
  readonly source: AgentSourceKind;
  readonly onClick: () => void;
}

export function RenewSignInButton({ source, onClick }: RenewSignInButtonProps) {
  return (
    <Button aria-label={`Obnoviť prihlásenie ${SOURCE_NAME[source]}`} onClick={onClick}>
      Obnoviť prihlásenie
    </Button>
  );
}
