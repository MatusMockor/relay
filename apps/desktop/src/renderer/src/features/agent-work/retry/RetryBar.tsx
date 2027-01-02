import type { AgentWorkDetail } from '@relay/shared';
import { ActButton } from '../ActButton';
import { meaningOf } from '../press/meaning';
import { useOpenedWork } from '../work-context';
import { unsentText } from '../write/unsent-text';
import { checkRetry, type RetryState, retryRun, useRetry } from './retry-store';

const PROGRESS: Readonly<Partial<Record<RetryState['kind'], string>>> = {
  sending: 'Odosielam…',
  checking: 'Kontrolujem…',
  done: 'Odoslané',
};
const SILENT_TEXT = 'Overiť sa to nepodarilo, zdroj neodpovedá.';
const CHECK_TEXT = 'Najprv skontroluj, či sa beh spustil.';

function RetryTrouble({ state }: { readonly state: RetryState }) {
  if (state.kind === 'failed') {
    return (
      <p className="cm-bad" role="alert">
        {unsentText('Nepodarilo sa odoslať', state.message)}
      </p>
    );
  }
  return state.kind === 'uncertain' ? (
    <p role="alert">
      <b>Neisté opakovanie.</b> {state.silent ? SILENT_TEXT : (state.message ?? CHECK_TEXT)}
    </p>
  ) : null;
}

export interface RetryBarProps {
  readonly sourceKey: string;
  readonly retry: NonNullable<AgentWorkDetail['retry']>;
  readonly blocked: boolean;
}

export function RetryBar({ sourceKey, retry, blocked }: RetryBarProps) {
  const opened = useOpenedWork();
  const offer = { sourceKey, retryKey: retry.key };
  const state = useRetry(opened.work, offer);
  const progress = PROGRESS[state.kind];
  return (
    <section className="aw-bar" aria-label="Neúspešný beh">
      <div className="aw-bar-t">
        <p className="fg">Posledný beh zlyhal.</p>
        <RetryTrouble state={state} />
      </div>
      {progress === undefined ? null : (
        <span className="cm-note" role="status">
          {progress}
        </span>
      )}
      <div className="aw-bar-f">
        {state.kind === 'uncertain' ? (
          <ActButton
            meaning={meaningOf('check', sourceKey, retry.key)}
            onClick={() => {
              void checkRetry(opened, offer);
            }}
          >
            Skontrolovať
          </ActButton>
        ) : (
          <ActButton
            meaning={meaningOf('retry', sourceKey, retry.key)}
            disabled={blocked || progress !== undefined}
            onClick={() => {
              void retryRun(opened, offer);
            }}
          >
            {retry.label}
          </ActButton>
        )}
      </div>
    </section>
  );
}
