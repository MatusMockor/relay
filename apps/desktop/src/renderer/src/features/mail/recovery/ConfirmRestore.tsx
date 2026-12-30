import { ConfirmDialog } from '@relay/ui';
import { mailName } from '../../../state/mail-name';
import { askToRestore, useRecoveredStore } from './recovered-store';

export function ConfirmRestore() {
  const asked = useRecoveredStore((state) => state.asked);
  if (asked === null) {
    return null;
  }
  return (
    <ConfirmDialog
      title="Otvoriť mail znova?"
      text={`Mail ${mailName(asked.subject)} už mohol odísť. Najprv pozri Odoslané. Ak ho odošleš znova, adresátovi môže prísť dvakrát.`}
      confirmLabel="Otvoriť ako koncept"
      onConfirm={() => {
        askToRestore(null);
        asked.open();
      }}
      onCancel={() => {
        askToRestore(null);
      }}
    />
  );
}
