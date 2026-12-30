import { Icon, IconButton, Sheet } from '@relay/ui';
import { useRef } from 'react';
import { CancelButton } from './CancelButton';
import type { LauncherClient } from './launcher-client';
import { LAUNCHER_TITLE } from './launcher-labels';
import type { LauncherOpening } from './launcher-store';
import { LauncherSession } from './LauncherSession';
import { LauncherSignIn } from './sign-in/LauncherSignIn';
import { useSignInGate } from './sign-in/use-sign-in-gate';

export interface LauncherDialogProps {
  readonly client: LauncherClient;
  readonly opening: LauncherOpening;
  readonly onClose: () => void;
}

export function LauncherDialog({ client, opening, onClose }: LauncherDialogProps) {
  const { passed, signedOut, signIn } = useSignInGate(client);
  const shortcut = useRef<(() => void) | null>(null);
  const onKey = (event: KeyboardEvent): boolean => {
    if (event.key !== 'Enter' || !(event.metaKey || event.ctrlKey)) {
      return false;
    }
    event.preventDefault();
    if (!event.repeat) {
      shortcut.current?.();
    }
    return true;
  };
  return (
    <Sheet label={LAUNCHER_TITLE} className="lch" onClose={onClose} onKey={onKey}>
      <header className="lch-head">
        <Icon name="robot" size={16} />
        <h3>{LAUNCHER_TITLE}</h3>
        <IconButton label="Zavrieť" shortcut={['Esc']} onClick={onClose}>
          <Icon name="x" />
        </IconButton>
      </header>
      {passed ? (
        <LauncherSession client={client} opening={opening} shortcut={shortcut} onClose={onClose} />
      ) : null}
      {passed || signedOut !== null ? null : (
        <div className="lch-foot">
          <CancelButton disabled={false} onCancel={onClose} />
        </div>
      )}
      {signedOut === null ? null : (
        <LauncherSignIn connection={signedOut} signIn={signIn} onCancel={onClose} />
      )}
    </Sheet>
  );
}
