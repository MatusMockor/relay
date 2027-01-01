import { Button } from '@relay/ui';
import { ActButton } from '../ActButton';
import { useOpenedWork } from '../work-context';
import { checkDecision, decideAgain, giveUpDecision } from './decide';
import type { DecisionState } from './decision-store';

type Uncertain = Extract<DecisionState, { readonly kind: 'uncertain' }>;

const CHECK_TEXT: Readonly<Record<Uncertain['check'], string>> = {
  none: 'Najprv skontroluj, či sa prejavilo.',
  checking: 'Zisťujem, či sa prejavilo…',
  missing: 'Požiadavka stále čaká.',
  failed: 'Overiť sa to nepodarilo, zdroj neodpovedá.',
};

const explanationOf = ({ check, message }: Uncertain): string =>
  check === 'none' ? (message ?? `Zdroj ho nepotvrdil. ${CHECK_TEXT.none}`) : CHECK_TEXT[check];

export function UnsureDecision({
  requestId,
  state,
  blocked,
}: {
  readonly requestId: string;
  readonly state: Uncertain;
  readonly blocked: boolean;
}) {
  const opened = useOpenedWork();
  return (
    <>
      <p role="alert">
        <b>Neisté rozhodnutie.</b> {explanationOf(state)}
      </p>
      <Button
        key="give-up"
        onClick={() => {
          giveUpDecision(opened, requestId);
        }}
      >
        Zrušiť
      </Button>
      {state.check === 'missing' ? (
        <ActButton
          key="again"
          disabled={blocked}
          onClick={() => {
            void decideAgain(opened, requestId);
          }}
        >
          Poslať znova
        </ActButton>
      ) : (
        <ActButton
          key="check"
          disabled={state.check === 'checking'}
          onClick={() => {
            void checkDecision(opened, requestId);
          }}
        >
          {state.check === 'checking' ? 'Kontrolujem…' : 'Skontrolovať'}
        </ActButton>
      )}
    </>
  );
}
