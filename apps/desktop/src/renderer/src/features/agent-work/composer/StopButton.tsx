import { useState } from 'react';
import { showToast } from '../../../state/toast-store';
import { ActButton } from '../ActButton';
import { meaningOf } from '../press/meaning';
import { useOpenedWork } from '../work-context';
import { actFailureText } from '../write/act-failure';
import { stopLabel } from './stop-label';

export interface StopButtonProps {
  readonly stopKey: string;
  readonly runs: number;
  readonly disabled: boolean;
}

export function StopButton({ stopKey, runs, disabled }: StopButtonProps) {
  const { work, client } = useOpenedWork();
  const [busy, setBusy] = useState(false);
  const stop = () => {
    setBusy(true);
    client
      .stop({ ref: work, stopKey })
      .catch((error: unknown) => {
        showToast(actFailureText('Nepodarilo sa zastaviť', error));
      })
      .finally(() => {
        setBusy(false);
      });
  };
  return (
    <ActButton meaning={meaningOf('stop', stopKey)} disabled={busy || disabled} onClick={stop}>
      {busy ? 'Zastavujem…' : stopLabel(runs)}
    </ActButton>
  );
}
