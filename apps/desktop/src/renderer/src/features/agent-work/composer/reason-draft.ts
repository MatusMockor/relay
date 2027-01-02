import type { AgentWorkRef } from '@relay/shared';
import {
  EMPTY_WORK_COMPOSER,
  type MessageDraft,
  patchWorkComposer,
  type WorkComposerState,
  workComposerOf,
} from './work-composer-store';
import type { WorkNote } from './work-drafts';

const NO_MESSAGE: MessageDraft = { text: '', files: [], lostFiles: [], replyKey: null };

const messageOf = ({ text, files, lostFiles, replyKey }: WorkComposerState): MessageDraft | null =>
  text === '' && files.length + lostFiles.length === 0
    ? null
    : { text, files, lostFiles, replyKey };

const withoutReason = (
  { reasons }: WorkComposerState,
  requestId: string,
): WorkComposerState['reasons'] =>
  Object.fromEntries(Object.entries(reasons).filter(([id]) => id !== requestId));

const keptReasons = (state: WorkComposerState): WorkComposerState['reasons'] => {
  const { note, text } = state;
  if (note === null) {
    return state.reasons;
  }
  const others = withoutReason(state, note.requestId);
  return text.trim() === '' ? others : { ...others, [note.requestId]: text };
};

const withMessage = (
  { aside }: WorkComposerState,
  reasons: WorkComposerState['reasons'],
): WorkComposerState => ({ ...EMPTY_WORK_COMPOSER, ...(aside ?? NO_MESSAGE), reasons });

export const reasonBegun = (state: WorkComposerState, note: WorkNote): WorkComposerState => {
  if (state.note?.requestId === note.requestId) {
    return { ...state, note, send: { kind: 'idle' } };
  }
  const reasons = keptReasons(state);
  return {
    ...EMPTY_WORK_COMPOSER,
    note,
    text: reasons[note.requestId] ?? '',
    aside: state.note === null ? messageOf(state) : state.aside,
    reasons,
  };
};

export const reasonLeft = (state: WorkComposerState): WorkComposerState =>
  withMessage(state, keptReasons(state));

export const reasonFinished = (state: WorkComposerState): WorkComposerState =>
  withMessage(
    state,
    state.note === null ? state.reasons : withoutReason(state, state.note.requestId),
  );

export const reasonAsMessage = (state: WorkComposerState): WorkComposerState => {
  const finished = reasonFinished(state);
  return {
    ...finished,
    text: [finished.text, state.text].filter((text) => text.trim() !== '').join('\n\n'),
  };
};

const change =
  (next: (state: WorkComposerState) => WorkComposerState) =>
  (work: AgentWorkRef): void => {
    const state = workComposerOf(work);
    if (state.note !== null) {
      patchWorkComposer(work, next(state));
    }
  };

export const leaveReason = change(reasonLeft);

export const finishReason = change(reasonFinished);

export const keepReasonAsMessage = change(reasonAsMessage);

export const beginReason = (work: AgentWorkRef, note: WorkNote): void => {
  patchWorkComposer(work, reasonBegun(workComposerOf(work), note));
};

export const keepReasonsOf = (work: AgentWorkRef, requestIds: readonly string[]): void => {
  const known = Object.entries(workComposerOf(work).reasons);
  const kept = known.filter(([requestId]) => requestIds.includes(requestId));
  if (kept.length < known.length) {
    patchWorkComposer(work, { reasons: Object.fromEntries(kept) });
  }
};
