import { type AgentWorkDecision, type AgentWorkDetail, MAX_AGENT_WORK_TEXT } from '@relay/shared';
import { isCurrent, type WorkState } from '../live/work-state';
import type { WorkComposerState } from './work-composer-store';
import type { WorkNote } from './work-drafts';

export type ShownWork = Pick<WorkState, 'detail' | 'problem' | 'fresh'>;

export const decisionFrom = ({ purpose, optionIds }: WorkNote, text: string): AgentWorkDecision => {
  if (purpose === 'return') {
    return { kind: 'return', note: text };
  }
  return purpose === 'reject'
    ? { kind: 'reject', reason: text }
    : { kind: 'answer', optionIds, text };
};

export const isNoteStale = (note: WorkNote | null, detail: AgentWorkDetail): boolean =>
  note !== null && !detail.requests.some(({ id }) => id === note.requestId);

export const holdsGoneReason = (
  { note, text }: Pick<WorkComposerState, 'note' | 'text'>,
  detail: AgentWorkDetail,
): boolean => isNoteStale(note, detail) && text.trim() !== '';

export const chosenLabels = (note: WorkNote | null, detail: AgentWorkDetail): readonly string[] => {
  const request = detail.requests.find(({ id }) => id === note?.requestId);
  return request?.kind === 'question'
    ? request.options.filter(({ id }) => note?.optionIds.includes(id)).map(({ label }) => label)
    : [];
};

export const isTooLong = ({ text }: Pick<WorkComposerState, 'text'>): boolean =>
  text.length > MAX_AGENT_WORK_TEXT;

export const hasDraft = ({ text, files, lostFiles }: WorkComposerState): boolean =>
  text !== '' || files.length > 0 || lostFiles.length > 0;

const hasContent = ({ text, files, note }: WorkComposerState): boolean =>
  text.trim() !== '' || (note === null && files.length > 0);

const isReachable = ({ note }: WorkComposerState, detail: AgentWorkDetail): boolean =>
  note === null ? detail.reply.allowed : !isNoteStale(note, detail);

export const isReplyChanged = (
  { note, replyKey }: Pick<WorkComposerState, 'note' | 'replyKey'>,
  detail: AgentWorkDetail,
): boolean => note === null && replyKey !== null && replyKey !== detail.replyKey;

const withoutSource = (key: string): string => key.slice(key.indexOf('.') + 1);

export const isOnlySourceChanged = (
  { replyKey }: Pick<WorkComposerState, 'replyKey'>,
  { sourceKey, replyKey: current }: Pick<AgentWorkDetail, 'sourceKey' | 'replyKey'>,
): boolean =>
  replyKey !== null &&
  current.startsWith(`${sourceKey}.`) &&
  !replyKey.startsWith(`${sourceKey}.`) &&
  withoutSource(replyKey) === withoutSource(current);

export const canDeliver = (
  state: WorkComposerState,
  { detail, problem, fresh }: ShownWork,
): boolean =>
  isCurrent({ problem, fresh }) &&
  detail !== null &&
  hasContent(state) &&
  !isTooLong(state) &&
  isReachable(state, detail) &&
  !isReplyChanged(state, detail);

export const isUnlocked = ({ send }: WorkComposerState): boolean =>
  send.kind === 'idle' || send.kind === 'failed';
