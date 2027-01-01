import { useState } from 'react';
import { showToast } from '../../../state/toast-store';
import { ActButton } from '../ActButton';
import { useOpenedWork } from '../work-context';
import { actFailureText } from '../write/act-failure';

export function StopButton({ disabled }: { readonly disabled: boolean }) {
  const { work, client } = useOpenedWork();
  const [busy, setBusy] = useState(false);
  const stop = () => {
    setBusy(true);
    client
      .stop(work)
      .catch((error: unknown) => {
        showToast(actFailureText('Nepodarilo sa zastaviť', error));
      })
      .finally(() => {
        setBusy(false);
      });
  };
  return (
    <ActButton disabled={busy || disabled} onClick={stop}>
      {busy ? 'Zastavujem…' : 'Zastaviť'}
    </ActButton>
  );
}
