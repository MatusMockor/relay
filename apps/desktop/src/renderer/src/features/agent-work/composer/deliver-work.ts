import type { AgentWorkDetail } from '@relay/shared';
import { showToast } from '../../../state/toast-store';
import { sentFileOf, uploadOf, type WorkFile } from '../../sent-files/sent-files';
import type { WorkState } from '../live/work-state';
import { markDecided } from '../requests/decide';
import { moveAfterDecision } from '../series/after-decision';
import type { OpenedWork } from '../work-context';
import { wasDelivered } from '../write/delivered';
import { outcomeOf, outcomeOfRepeat } from '../write/write-outcome';
import { finishReason } from './reason-draft';
import { isSentElsewhere, missingFilesOf } from './sent-work';
import {
  clearWorkComposer,
  patchWorkComposer,
  type WorkComposerState,
  workComposerOf,
  type WorkSend,
} from './work-composer-store';
import type { WorkAttempt } from './work-drafts';
import { uploadsOf } from './work-files';
import { canDeliver, decisionFrom, isNoteStale, isUnlocked } from './work-target';

type Shown = Pick<WorkState, 'detail' | 'problem'>;

interface Delivery {
  readonly attempt: WorkAttempt;
  readonly uploads: readonly WorkFile[];
  readonly replyKey: string;
  readonly repeated: boolean;
}

export const DELIVERED_TEXT = 'Správa dorazila.';
const UNREADABLE_FILE = 'Súbor sa nepodarilo prečítať. Odstráň ho a prilož znova.';

const readFiles = (state: WorkComposerState): Promise<WorkFile[] | null> =>
  state.note === null ? uploadsOf(state.files).catch(() => null) : Promise.resolve([]);

const settle = (opened: OpenedWork, { note }: WorkComposerState): void => {
  const { work } = opened;
  if (note === null) {
    clearWorkComposer(work);
    return;
  }
  finishReason(work);
  markDecided(opened, note.requestId);
};

const deliver = async (opened: OpenedWork, delivery: Delivery): Promise<void> => {
  const { work, client } = opened;
  const { attempt, uploads, replyKey, repeated } = delivery;
  const { requestKey, sourceKey } = attempt;
  const state = workComposerOf(work);
  const { text, note } = state;
  const sending: WorkSend = { kind: 'sending', attempt };
  patchWorkComposer(work, { send: sending });
  const write = () =>
    note === null
      ? client.reply({
          ref: work,
          sourceKey,
          replyKey,
          text,
          files: uploads.map(uploadOf),
          requestKey,
          repeated,
        })
      : client.decide({
          ref: work,
          requestId: note.requestId,
          decision: decisionFrom(note, text),
          requestKey,
          repeated,
        });
  const outcome = await (repeated ? outcomeOfRepeat(write) : outcomeOf(write));
  if (workComposerOf(work).send !== sending) {
    return;
  }
  if (outcome.kind === 'done') {
    settle(opened, state);
    if (note !== null) {
      await moveAfterDecision(opened, note.requestId);
    }
    return;
  }
  patchWorkComposer(work, {
    send: outcome.kind === 'uncertain' ? { ...outcome, attempt, uploads, check: 'none' } : outcome,
  });
};

export const submitWork = async (opened: OpenedWork, shown: Shown): Promise<void> => {
  const { work } = opened;
  const state = workComposerOf(work);
  const { detail } = shown;
  if (detail === null || !isUnlocked(state) || !canDeliver(state, shown)) {
    return;
  }
  patchWorkComposer(work, { send: { kind: 'sending', attempt: null } });
  const uploads = await readFiles(state);
  if (uploads === null) {
    patchWorkComposer(work, { send: { kind: 'failed', message: UNREADABLE_FILE } });
    return;
  }
  const { sourceKey, replyKey } = detail;
  const files = uploads.map(sentFileOf);
  await deliver(opened, {
    attempt: { requestKey: crypto.randomUUID(), sourceKey, files },
    uploads,
    replyKey,
    repeated: false,
  });
};

export const canResend = (state: WorkComposerState, shown: Shown): boolean =>
  state.send.kind === 'uncertain' &&
  state.send.check === 'missing' &&
  missingFilesOf(state).length === 0 &&
  shown.detail !== null &&
  !isSentElsewhere(state, shown.detail) &&
  canDeliver(state, shown);

export const resendWork = async (opened: OpenedWork, shown: Shown): Promise<void> => {
  const state = workComposerOf(opened.work);
  const { detail } = shown;
  if (detail === null || state.send.kind !== 'uncertain' || !canResend(state, shown)) {
    return;
  }
  const { attempt, uploads } = state.send;
  await deliver(opened, { attempt, uploads, replyKey: detail.replyKey, repeated: true });
};

export const settleIfDelivered = (opened: OpenedWork, detail: AgentWorkDetail): boolean => {
  const state = workComposerOf(opened.work);
  const { send } = state;
  if (send.kind !== 'uncertain' || !wasDelivered(detail.entries, send.attempt.requestKey)) {
    return false;
  }
  settle(opened, state);
  showToast(DELIVERED_TEXT);
  return true;
};

export const checkWork = async (opened: OpenedWork): Promise<void> => {
  const { work, watcher } = opened;
  const { send } = workComposerOf(work);
  if (send.kind !== 'uncertain' || send.check === 'checking') {
    return;
  }
  patchWorkComposer(work, { send: { ...send, check: 'checking' } });
  const detail = await watcher.reread();
  const { send: checked, note } = workComposerOf(work);
  if (checked.kind !== 'uncertain' || checked.attempt !== send.attempt) {
    return;
  }
  if (detail === null) {
    patchWorkComposer(work, { send: { ...checked, check: 'failed' } });
    return;
  }
  if (settleIfDelivered(opened, detail)) {
    return;
  }
  patchWorkComposer(work, {
    send: { ...checked, check: isNoteStale(note, detail) ? 'gone' : 'missing' },
  });
};
