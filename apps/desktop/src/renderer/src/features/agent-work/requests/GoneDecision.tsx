import { ActButton } from '../ActButton';
import { meaningOf } from '../press/meaning';
import { useOpenedWork } from '../work-context';
import { useSaidAbove } from '../write/use-unsent-text';
import { giveUpDecision } from './decide';
import type { UnsettledDecision } from './decision-store';
import { actOf } from './decision-words';

const GONE_TEXT = 'Požiadavka už nečaká, no zdroj nepotvrdil, že zabralo práve toto.';

export function GoneDecision({ requestId, state }: UnsettledDecision) {
  const opened = useOpenedWork();
  const isSaidAbove = useSaidAbove();
  const failed = state.kind === 'failed';
  const reason = state.kind === 'failed' ? state.message : GONE_TEXT;
  const label = failed ? 'Neodoslané rozhodnutie' : 'Neisté rozhodnutie';
  return (
    <section className="aw-bar" aria-label={label}>
      <div className="aw-bar-t">
        <p className={failed ? 'cm-bad' : undefined} role="alert">
          <b>{`${label}: ${actOf(state.attempt.decision, null)}.`}</b>{' '}
          {isSaidAbove(reason) ? null : reason}
        </p>
      </div>
      <div className="aw-bar-f">
        <ActButton
          meaning={meaningOf('seen', state.kind, state.attempt.requestKey)}
          onClick={() => {
            giveUpDecision(opened, requestId);
          }}
        >
          Rozumiem
        </ActButton>
      </div>
    </section>
  );
}
