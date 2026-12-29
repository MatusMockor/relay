import { ConfirmDialog } from '@relay/ui';
import { mailName } from '../../../state/mail-name';
import { askToRestore, useRecoveredStore } from './recovered-store';
import { useOpenRecovered } from './use-open-recovered';

export function ConfirmRestore() {
  const copy = useRecoveredStore((state) => state.asked);
  const openRecovered = useOpenRecovered();
  if (copy === null) {
    return null;
  }
  return (
    <ConfirmDialog
      title="Otvoriť mail znova?"
      text={`Mail ${mailName(copy.content.subject)} už mohol odísť. Najprv pozri Odoslané. Ak ho odošleš znova, adresátovi môže prísť dvakrát.`}
      confirmLabel="Otvoriť ako koncept"
      onConfirm={() => {
        askToRestore(null);
        openRecovered(copy);
      }}
      onCancel={() => {
        askToRestore(null);
      }}
    />
  );
}
