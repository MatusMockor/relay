import { MAX_AGENT_WORK_TEXT } from '@relay/shared';
import { Button } from '@relay/ui';
import type { ReactNode } from 'react';
import { SOURCE_NAME } from '../../agents/source-meta';
import { ActButton } from '../ActButton';
import { useOpenedWork } from '../work-context';
import { checkWork } from './deliver-work';
import {
  clearWorkComposer,
  patchWorkComposer,
  type WorkComposerState,
  type WorkSend,
} from './work-composer-store';
import { isTooLong } from './work-target';

type Uncertain = Extract<WorkSend, { readonly kind: 'uncertain' }>;

const CHECK_TEXT: Readonly<Record<Uncertain['check'], string>> = {
  none: 'Najprv skontroluj, či správa dorazila.',
  checking: 'Zisťujem, či správa dorazila…',
  missing: 'V histórii ju nevidno.',
  gone: 'Požiadavka už na odpoveď nečaká, no tvoj text v histórii nevidno.',
  failed: 'Overiť sa to nepodarilo, zdroj neodpovedá.',
};

const explanationOf = ({ check, message }: Uncertain, source: string): string =>
  check === 'none'
    ? (message ?? `${source} nepotvrdil, či správa odišla. ${CHECK_TEXT.none}`)
    : CHECK_TEXT[check];

function Unsure({
  state,
  send,
  onResend,
}: {
  readonly state: WorkComposerState;
  readonly send: Uncertain;
  readonly onResend: () => void;
}) {
  const opened = useOpenedWork();
  const { work } = opened;
  const lost = state.lostFiles.length > 0;
  const unlock = () => {
    patchWorkComposer(work, { send: { kind: 'idle' }, note: null });
  };
  return (
    <div className="cm-unsure" role="alert">
      <p>
        <b>Neisté odoslanie.</b> {explanationOf(send, SOURCE_NAME[work.source])}
        {lost ? ` Prílohy treba pridať znova: ${state.lostFiles.join(', ')}.` : null}
      </p>
      <div className="cm-unsure-f">
        <Button
          key="discard"
          onClick={() => {
            clearWorkComposer(work);
          }}
        >
          Odišla, zahodiť text
        </Button>
        {send.check === 'missing' && !lost ? (
          <ActButton key="resend" onClick={onResend}>
            Poslať znova
          </ActButton>
        ) : null}
        {send.check === 'gone' || (send.check === 'missing' && lost) ? (
          <ActButton key="unlock" onClick={unlock}>
            Upraviť text
          </ActButton>
        ) : null}
        {send.check === 'missing' || send.check === 'gone' ? null : (
          <ActButton
            key="check"
            disabled={send.check === 'checking'}
            onClick={() => {
              void checkWork(opened);
            }}
          >
            {send.check === 'checking' ? 'Kontrolujem…' : 'Skontrolovať'}
          </ActButton>
        )}
      </div>
    </div>
  );
}

function Warning({ text, children }: { readonly text: string; readonly children: ReactNode }) {
  return (
    <div className="cm-unsure" role="alert">
      <p>{text}</p>
      <div className="cm-unsure-f">{children}</div>
    </div>
  );
}

export interface WorkComposerNoticeProps {
  readonly state: WorkComposerState;
  readonly stale: boolean;
  readonly closedReason: string | null;
  readonly onResend: () => void;
}

export function WorkComposerNotice({
  state,
  stale,
  closedReason,
  onResend,
}: WorkComposerNoticeProps) {
  const { work } = useOpenedWork();
  const { send, lostFiles } = state;
  if (send.kind === 'uncertain') {
    return <Unsure state={state} send={send} onResend={onResend} />;
  }
  if (stale && send.kind !== 'sending') {
    return (
      <Warning text="Požiadavka sa medzitým zmenila alebo už nečaká. Text ostal tu.">
        <Button
          onClick={() => {
            patchWorkComposer(work, { note: null });
          }}
        >
          Nechať ako správu
        </Button>
      </Warning>
    );
  }
  if (send.kind === 'failed') {
    return <p className="cm-bad" role="alert">{`Správa sa neodoslala: ${send.message}`}</p>;
  }
  if (isTooLong(state)) {
    return (
      <p className="cm-bad" role="alert">
        {`Správa je dlhšia ako ${MAX_AGENT_WORK_TEXT.toLocaleString('sk-SK')} znakov.`}
      </p>
    );
  }
  if (lostFiles.length > 0) {
    return (
      <Warning
        text={`Prílohy sa po reštarte nezachovali, pridaj ich znova: ${lostFiles.join(', ')}.`}
      >
        <Button
          onClick={() => {
            patchWorkComposer(work, { lostFiles: [] });
          }}
        >
          Rozumiem
        </Button>
      </Warning>
    );
  }
  return closedReason === null ? null : (
    <p className="cm-note" role="status">
      {closedReason}
    </p>
  );
}
