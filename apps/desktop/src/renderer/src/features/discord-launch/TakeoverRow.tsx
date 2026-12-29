import { Button } from '@relay/ui';
import { SettingRow } from '../settings/SettingRow';

export interface TakeoverRowProps {
  readonly pending: boolean;
  readonly onTakeOver: () => void;
}

export function TakeoverRow({ pending, onTakeOver }: TakeoverRowProps) {
  return (
    <SettingRow
      title="Služba je už nastavená z terminálu"
      description="Relay si môže skopírovať jej token, históriu a predvolený model. Pôvodné súbory nezmení ani nezmaže. Službu v termináli najprv vypni a potom ju už nezapínaj. Do T3 Code sa prihlásiš znova."
    >
      <Button disabled={pending} onClick={onTakeOver}>
        Prevziať nastavenie
      </Button>
    </SettingRow>
  );
}
