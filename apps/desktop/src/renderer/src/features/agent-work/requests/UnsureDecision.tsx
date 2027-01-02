import type { AgentWorkRequest } from '@relay/shared';
import { ActButton } from '../ActButton';
import { meaningOf } from '../press/meaning';
import { useOpenedWork } from '../work-context';
import { checkDecision, decideAgain, giveUpDecision } from './decide';
import type { UncertainDecision } from './decision-store';
import { actOf } from './decision-words';

const CHECK_TEXT: Readonly<Record<UncertainDecision['check'], string>> = {
  none: 'Najprv skontroluj, či sa prejavilo.',
  checking: 'Zisťujem, či sa prejavilo…',
  missing: 'Požiadavka stále čaká.',
  failed: 'Overiť sa to nepodarilo, zdroj neodpovedá.',
};

const explanationOf = ({ check, message }: UncertainDecision): string =>
  check === 'none' ? (message ?? `Zdroj ho nepotvrdil. ${CHECK_TEXT.none}`) : CHECK_TEXT[check];

export interface UnsureDecisionTextProps {
  readonly state: UncertainDecision;
  readonly request: AgentWorkRequest;
}

export function UnsureDecisionText({ state, request }: UnsureDecisionTextProps) {
  return (
    <p role="alert">
      <b>{`Neisté rozhodnutie: ${actOf(state.attempt.decision, request)}.`}</b>{' '}
      {explanationOf(state)}
    </p>
  );
}

export interface UnsureDecisionActsProps {
  readonly state: UncertainDecision;
  readonly requestId: string;
  readonly blocked: boolean;
}

export function UnsureDecisionActs({ state, requestId, blocked }: UnsureDecisionActsProps) {
  const opened = useOpenedWork();
  const { requestKey } = state.attempt;
  return (
    <>
      <ActButton
        meaning={meaningOf('give-up', requestKey)}
        disabled={blocked}
        onClick={() => {
          giveUpDecision(opened, requestId);
        }}
      >
        Rozhodnúť nanovo
      </ActButton>
      {state.check === 'missing' ? (
        <ActButton
          meaning={meaningOf('again', requestKey)}
          disabled={blocked}
          onClick={() => {
            void decideAgain(opened, requestId);
          }}
        >
          Poslať znova
        </ActButton>
      ) : (
        <ActButton
          meaning={meaningOf('check', requestKey)}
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
