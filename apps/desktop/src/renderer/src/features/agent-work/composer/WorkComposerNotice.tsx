import { MAX_AGENT_WORK_TEXT } from '@relay/shared';
import type { ReactNode } from 'react';
import { ActButton } from '../ActButton';
import { meaningOf } from '../press/meaning';
import { useOpenedWork } from '../work-context';
import { type UnsentText, useUnsentText } from '../write/use-unsent-text';
import { finishReason, keepReasonAsMessage } from './reason-draft';
import { UnsureWork } from './UnsureWork';
import { patchWorkComposer, type WorkComposerState } from './work-composer-store';
import { isTooLong } from './work-target';

const UNSENT_TITLE = 'Správa sa neodoslala';
const KEPT_TEXT = 'Text ostal tu.';
const STALE_TEXT = 'Požiadavka sa medzitým zmenila alebo už nečaká.';

const staleText = ({ send }: WorkComposerState, unsentText: UnsentText): string =>
  `${send.kind === 'failed' ? unsentText(UNSENT_TITLE, send.message) : STALE_TEXT} ${KEPT_TEXT}`;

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
  readonly changed: boolean;
  readonly elsewhere: boolean;
  readonly closedReason: string | null;
  readonly canResend: boolean;
  readonly onResend: () => void;
}

export function WorkComposerNotice({
  state,
  stale,
  changed,
  elsewhere,
  closedReason,
  canResend,
  onResend,
}: WorkComposerNoticeProps) {
  const { work } = useOpenedWork();
  const unsentText = useUnsentText();
  const { send, lostFiles } = state;
  if (send.kind === 'uncertain') {
    return (
      <UnsureWork
        state={state}
        send={send}
        stale={stale}
        elsewhere={elsewhere}
        canResend={canResend}
        onResend={onResend}
      />
    );
  }
  if (stale && send.kind !== 'sending') {
    return (
      <Warning text={staleText(state, unsentText)}>
        <ActButton
          meaning={meaningOf('discard', state.note)}
          onClick={() => {
            finishReason(work);
          }}
        >
          Zahodiť
        </ActButton>
        <ActButton
          meaning={meaningOf('keep', state.note)}
          onClick={() => {
            keepReasonAsMessage(work);
          }}
        >
          Nechať ako správu
        </ActButton>
      </Warning>
    );
  }
  if (send.kind === 'failed') {
    return changed ? null : (
      <p className="cm-bad" role="alert">
        {unsentText(UNSENT_TITLE, send.message)}
      </p>
    );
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
        <ActButton
          meaning={meaningOf('lost', lostFiles)}
          onClick={() => {
            patchWorkComposer(work, { lostFiles: [] });
          }}
        >
          Rozumiem
        </ActButton>
      </Warning>
    );
  }
  return closedReason === null ? null : (
    <p className="cm-note" role="status">
      {closedReason}
    </p>
  );
}
