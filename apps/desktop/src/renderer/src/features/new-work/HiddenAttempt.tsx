import type { AgentSourceKind } from '@relay/shared';
import { Button } from '@relay/ui';
import { SOURCES } from '../../state/folders';
import { SOURCE_NAME } from '../agents/source-meta';
import { selectFolder } from '../mail/navigation';
import { closeNewWork } from './open-new-work';
import { finishWriting, startAnew, useNewWorkStore } from './state/new-work-store';
import { WorkFooter } from './WorkFooter';

export const manageSources = (): void => {
  closeNewWork();
  selectFolder(SOURCES);
};

export interface HiddenAttemptProps {
  readonly source: AgentSourceKind;
}

export function HiddenAttempt({ source }: HiddenAttemptProps) {
  const name = SOURCE_NAME[source];
  const sending = useNewWorkStore((state) => state.phase.kind === 'sending');
  if (sending) {
    return (
      <div className="lch-form">
        <p className="lch-lead" role="status">
          {`Zadanie sa práve posiela do ${name}. Výsledok sa ukáže, keď odpovie.`}
        </p>
        <WorkFooter cancelLabel="Zavrieť" onCancel={closeNewWork} />
      </div>
    );
  }
  return (
    <div className="lch-form">
      <div className="cm-unsure" role="alert">
        <p>
          <b>Neisté zadanie.</b>{' '}
          {`${name} nepotvrdil posledné zadanie a teraz je skrytý, takže sa to nedá skontrolovať. Zobraz ho v zdrojoch, alebo sa rozhodni sám. Text zostáva uložený.`}
        </p>
        <div className="cm-unsure-f">
          <Button onClick={finishWriting}>Vzniklo, zahodiť text</Button>
          <Button onClick={startAnew}>Upraviť ako nové zadanie</Button>
        </div>
      </div>
      <WorkFooter cancelLabel="Zavrieť" onCancel={closeNewWork}>
        <Button variant="primary" onClick={manageSources}>
          Spravovať zdroje
        </Button>
      </WorkFooter>
    </div>
  );
}
