import { Button } from '@relay/ui';
import { openLaunchSettings } from './launch-setup';

export interface NothingSetUpProps {
  readonly offersChecks: boolean;
  readonly onAdd: () => void;
}

const SHORTCUTS_ONLY =
  'Pridaj si skratku na server alebo kanál a otvoríš ho priamo v Relay. Správy Relay nečíta.';
const WITH_CHECKS =
  'Pridaj si skratku na server alebo kanál a otvoríš ho priamo v Relay. Ak nastavíš aj kontroly, pravým klikom na správu v Discorde spustíš kontrolu v T3 Code.';

export function NothingSetUp({ offersChecks, onAdd }: NothingSetUpProps) {
  return (
    <>
      <p>{offersChecks ? WITH_CHECKS : SHORTCUTS_ONLY}</p>
      <div className="dh-acts">
        <Button variant="primary" onClick={onAdd}>
          Pridať skratku
        </Button>
        {offersChecks ? <Button onClick={openLaunchSettings}>Nastaviť kontroly</Button> : null}
      </div>
    </>
  );
}
