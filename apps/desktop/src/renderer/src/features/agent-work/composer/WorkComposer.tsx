import type { AgentWorkDetail } from '@relay/shared';
import { cx, Icon, IconButton } from '@relay/ui';
import { useEffect, useRef } from 'react';
import { formatSize } from '../../attachments/format-size';
import { AttachmentChip } from '../../compose/attachments/AttachmentChip';
import { ComposerArea } from '../../messenger/composer/ComposerArea';
import { ActButton } from '../ActButton';
import type { WorkState } from '../live/work-state';
import { useOpenedWork } from '../work-context';
import { resendWork, settleIfDelivered, submitWork } from './deliver-work';
import { NoteLine } from './NoteLine';
import { NOTE_WORDS } from './note-words';
import { StopButton } from './StopButton';
import { useWorkFiles } from './use-work-files';
import { patchWorkComposer, useWorkComposer } from './work-composer-store';
import { canDeliver, chosenLabels, isNoteStale, isUnlocked } from './work-target';
import { WorkComposerNotice } from './WorkComposerNotice';

const placeholderOf = ({ ref, agent }: AgentWorkDetail): string => {
  if (ref.source === 'hermes') {
    return 'Napísať Hermesovi';
  }
  return agent === null ? 'Napísať komentár' : `Napísať agentovi ${agent.name}`;
};

export interface WorkComposerProps {
  readonly detail: AgentWorkDetail;
  readonly problem: WorkState['problem'];
}

export function WorkComposer({ detail, problem }: WorkComposerProps) {
  const opened = useOpenedWork();
  const { work } = opened;
  const state = useWorkComposer(work);
  const area = useRef<HTMLTextAreaElement>(null);
  const { note, send } = state;
  const unlocked = isUnlocked(state);
  const files = useWorkFiles(detail.acceptsFiles && note === null && unlocked);
  const shown = { detail, problem };
  const words = note === null ? null : NOTE_WORDS[note.purpose];
  const label = words?.placeholder ?? placeholderOf(detail);
  const closedReason = note === null && !detail.reply.allowed ? detail.reply.reason : null;
  useEffect(() => {
    settleIfDelivered(opened, detail);
  }, [detail, opened, send]);

  const stop =
    detail.stopKey === null ? null : (
      <StopButton stopKey={detail.stopKey} disabled={problem !== null} />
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
  const leaveNote = () => {
    patchWorkComposer(work, { note: null });
    area.current?.focus();
  };
  return (
    <div
      className={cx(
        'cm-cmp',
        send.kind === 'uncertain' && 'unsure',
        files.drop?.active === true && 'aw-drop',
      )}
      {...files.drop?.handlers}
    >
      <WorkComposerNotice
        state={state}
        stale={isNoteStale(note, detail)}
        closedReason={closedReason}
        onResend={() => {
          void resendWork(opened, shown);
        }}
      />
      {words === null ? null : (
        <NoteLine
          words={words}
          chosen={chosenLabels(note, detail)}
          disabled={!unlocked}
          onCancel={leaveNote}
        />
      )}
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
            patchWorkComposer(work, { text, send: { kind: 'idle' } });
          }}
          onSubmit={submit}
          onCancel={note === null || !unlocked ? undefined : leaveNote}
        />
      </div>
      {state.files.length === 0 || note !== null ? null : (
        <ul className="att-chips aw-chips" aria-label="Prílohy">
          {state.files.map(({ key, name, content }) => (
            <AttachmentChip
              key={key}
              kind="ready"
              name={name}
              status={formatSize(content.size)}
              disabled={!unlocked}
              onRemove={() => {
                files.remove(key);
              }}
            />
          ))}
        </ul>
      )}
      <div className="cm-cmp-f">
        {detail.acceptsFiles && note === null ? (
          <IconButton label="Priložiť súbor" disabled={!unlocked} onClick={files.pick}>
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
