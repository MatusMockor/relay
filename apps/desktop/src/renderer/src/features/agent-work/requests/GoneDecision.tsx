import { Button } from '@relay/ui';
import { useOpenedWork } from '../work-context';
import { giveUpDecision } from './decide';
import type { GoneUncertain } from './decision-store';
import { actOf } from './decision-words';

const GONE_TEXT = 'Požiadavka už nečaká, no zdroj nepotvrdil, že zabralo práve toto.';

export function GoneDecision({ requestId, state }: GoneUncertain) {
  const opened = useOpenedWork();
  return (
    <section className="aw-bar" aria-label="Neisté rozhodnutie">
      <div className="aw-bar-t">
        <p role="alert">
          <b>{`Neisté rozhodnutie: ${actOf(state.attempt.decision, null)}.`}</b> {GONE_TEXT}
        </p>
      </div>
      <div className="aw-bar-f">
        <Button
          onClick={() => {
            giveUpDecision(opened, requestId);
          }}
        >
          Rozumiem
        </Button>
      </div>
    </section>
  );
}
