import type { AgentWorkDetail } from '@relay/shared';
import { cx, Icon, IconButton } from '@relay/ui';
import { useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { ComposerArea } from '../../messenger/composer/ComposerArea';
import { ActButton } from '../ActButton';
import { meaningOf } from '../press/meaning';
import { isCurrent, type WorkState } from '../live/work-state';
import { useOpenedWork } from '../work-context';
import { canResend, resendWork, settleIfDelivered, submitWork } from './deliver-work';
import { ChosenAnswers } from './ChosenAnswers';
import { NOTE_WORDS } from './note-words';
import { keepReasonsOf, leaveReason } from './reason-draft';
import { ReplyMeaning } from './ReplyMeaning';
import { StopButton } from './StopButton';
import { isSentElsewhere, missingFilesOf } from './sent-work';
import { useLeaveFinishedReason } from './use-leave-finished-reason';
import { type FilesMode, useWorkFiles } from './use-work-files';
import { patchWorkComposer, useWorkComposer, type WorkComposerState } from './work-composer-store';
import {
  canDeliver,
  chosenLabels,
  hasDraft,
  holdsGoneReason,
  isNoteStale,
  isOnlySourceChanged,
  isReplyChanged,
  isUnlocked,
} from './work-target';
import { WorkComposerNotice } from './WorkComposerNotice';
import { WorkFileChips } from './WorkFileChips';

const placeholderOf = ({ ref, agent }: AgentWorkDetail): string => {
  if (ref.source === 'hermes') {
    return 'Napísať Hermesovi';
  }
  return agent === null ? 'Napísať komentár' : `Napísať agentovi ${agent.name}`;
};

const filesModeOf = (state: WorkComposerState, detail: AgentWorkDetail): FilesMode => {
  if (!detail.acceptsFiles || state.note !== null) {
    return 'closed';
  }
  if (isUnlocked(state)) {
    return 'add';
  }
  return missingFilesOf(state).length > 0 && !isSentElsewhere(state, detail)
    ? 'takeBack'
    : 'closed';
};

const isEmpty = (state: WorkComposerState): boolean =>
  state.note === null && state.send.kind === 'idle' && !hasDraft(state);

export interface WorkComposerProps {
  readonly detail: AgentWorkDetail;
  readonly problem: WorkState['problem'];
  readonly fresh: WorkState['fresh'];
}

export function WorkComposer({ detail, problem, fresh }: WorkComposerProps) {
  const opened = useOpenedWork();
  const { work } = opened;
  const state = useWorkComposer(work);
  const area = useRef<HTMLTextAreaElement>(null);
  const { note, replyKey, send } = state;
  const unlocked = isUnlocked(state);
  const elsewhere = isSentElsewhere(state, detail);
  const filesMode = filesModeOf(state, detail);
  const files = useWorkFiles(filesMode);
  const shown = { detail, problem, fresh };
  const words = note === null ? null : NOTE_WORDS[note.purpose];
  const label = words?.placeholder ?? placeholderOf(detail);
  const closedReason = note === null && !detail.reply.allowed ? detail.reply.reason : null;
  useEffect(() => {
    settleIfDelivered(opened, detail);
  }, [detail, opened, send]);
  useEffect(() => {
    if (isCurrent({ problem, fresh })) {
      keepReasonsOf(
        work,
        detail.requests.map(({ id }) => id),
      );
    }
  }, [detail.requests, fresh, problem, work]);
  useLeaveFinishedReason(area, note);
  const unseen = note === null && replyKey === null && hasDraft(state);
  useEffect(() => {
    if (unseen) {
      patchWorkComposer(work, { replyKey: detail.replyKey });
    }
  }, [detail.replyKey, unseen, work]);

  const stop =
    detail.stopKey === null ? null : (
      <StopButton stopKey={detail.stopKey} runs={detail.workingRuns} disabled={!isCurrent(shown)} />
    );
  if (closedReason !== null && state.text === '' && send.kind === 'idle') {
    return (
      <p className="cm-ro">
        <Icon name="lock" size={14} />
        {closedReason}
        {stop}
      </p>
    );
  }
  const submit = () => {
    void submitWork(opened, shown);
  };
  const changed = send.kind !== 'sending' && !elsewhere && isReplyChanged(state, detail);
  const leavable = note !== null && unlocked && !holdsGoneReason(state, detail);
  const leaveNote = () => {
    flushSync(() => {
      leaveReason(work);
    });
    area.current?.focus();
  };
  return (
    <div
      className={cx(
        'cm-cmp',
        send.kind === 'uncertain' && 'unsure',
        isEmpty(state) && 'aw-idle',
        files.drop?.active === true && 'aw-drop',
      )}
      {...files.drop?.handlers}
    >
      <WorkComposerNotice
        state={state}
        stale={isNoteStale(note, detail)}
        changed={changed}
        elsewhere={elsewhere}
        closedReason={closedReason}
        canResend={canResend(state, shown)}
        onResend={() => {
          void resendWork(opened, shown);
        }}
      />
      <ChosenAnswers labels={chosenLabels(note, detail)} />
      {note === null && closedReason === null ? (
        <ReplyMeaning
          replyKey={detail.replyKey}
          notice={detail.replyNotice}
          changed={changed}
          moved={isOnlySourceChanged(state, detail)}
          onSeen={() => {
            patchWorkComposer(work, { replyKey: detail.replyKey });
            area.current?.focus();
          }}
        />
      ) : null}
      <div className="cm-field">
        <ComposerArea
          area={area}
          rows={2}
          label={label}
          placeholder={label}
          value={state.text}
          readOnly={!unlocked}
          onPaste={files.onPaste}
          onText={(text) => {
            patchWorkComposer(work, {
              text,
              replyKey: note === null ? (replyKey ?? detail.replyKey) : replyKey,
              send: { kind: 'idle' },
            });
          }}
          onSubmit={submit}
          onCancel={leavable ? leaveNote : undefined}
        />
      </div>
      {note === null ? (
        <WorkFileChips files={state.files} disabled={!unlocked} onRemove={files.remove} />
      ) : null}
      <div className="cm-cmp-f">
        {detail.acceptsFiles && note === null ? (
          <IconButton label="Priložiť súbor" disabled={filesMode === 'closed'} onClick={files.pick}>
            <Icon name="clip" />
          </IconButton>
        ) : null}
        {files.input}
        <span className="sp" />
        {send.kind === 'sending' ? (
          <span className="cm-note" role="status">
            Odosielam…
          </span>
        ) : null}
        {stop}
        <ActButton
          meaning={meaningOf('send', note?.purpose, note?.requestId, detail.replyKey)}
          variant="primary"
          className="cm-send"
          title="Odoslať (Enter)"
          disabled={!unlocked || !canDeliver(state, shown)}
          onClick={submit}
        >
          <Icon name="send" size={14} />
          {words?.submit ?? 'Odoslať'}
        </ActButton>
      </div>
    </div>
  );
}
