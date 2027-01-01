import { Button } from '@relay/ui';
import { useOpenedWork } from '../work-context';
import { giveUpDecision } from './decide';
import type { UnsettledDecision } from './decision-store';
import { actOf } from './decision-words';

const GONE_TEXT = 'Požiadavka už nečaká, no zdroj nepotvrdil, že zabralo práve toto.';

export function GoneDecision({ requestId, state }: UnsettledDecision) {
  const opened = useOpenedWork();
  const failed = state.kind === 'failed';
  const label = failed ? 'Neodoslané rozhodnutie' : 'Neisté rozhodnutie';
  return (
    <section className="aw-bar" aria-label={label}>
      <div className="aw-bar-t">
        <p className={failed ? 'cm-bad' : undefined} role="alert">
          <b>{`${label}: ${actOf(state.attempt.decision, null)}.`}</b>{' '}
          {failed ? state.message : GONE_TEXT}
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
