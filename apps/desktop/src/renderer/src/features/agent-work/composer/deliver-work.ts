import type { AgentWorkDetail, AgentWorkUpload } from '@relay/shared';
import { showToast } from '../../../state/toast-store';
import type { WorkState } from '../live/work-state';
import { markDecided } from '../requests/decide';
import type { OpenedWork } from '../work-context';
import { wasDelivered } from '../write/delivered';
import { outcomeOf, outcomeOfRepeat, stillUncertain } from '../write/write-outcome';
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
  readonly sourceKey: string;
  readonly replyKey: string;
  readonly repeated: boolean;
}

export const DELIVERED_TEXT = 'Správa dorazila.';
const UNREADABLE_FILE = 'Súbor sa nepodarilo prečítať. Odstráň ho a prilož znova.';
const UNREADABLE_ON_REPEAT = 'Súbor sa nepodarilo prečítať.';

const readFiles = (state: WorkComposerState): Promise<AgentWorkUpload[] | null> =>
  state.note === null ? uploadsOf(state.files).catch(() => null) : Promise.resolve([]);

const settle = (opened: OpenedWork, { note, files }: WorkComposerState): void => {
  const { work } = opened;
  clearWorkComposer(work);
  if (note !== null) {
    patchWorkComposer(work, { files });
    markDecided(opened, note.requestId);
  }
};

const unreadable = (
  { files }: WorkComposerState,
  { attempt, repeated }: Delivery,
): Partial<WorkComposerState> =>
  repeated
    ? {
        files: [],
        lostFiles: files.map(({ name }) => name),
        send: { ...stillUncertain(UNREADABLE_ON_REPEAT), attempt, check: 'none' },
      }
    : { send: { kind: 'failed', message: UNREADABLE_FILE } };

const deliver = async (opened: OpenedWork, delivery: Delivery): Promise<void> => {
  const { work, client } = opened;
  const { attempt, sourceKey, replyKey, repeated } = delivery;
  const { requestKey } = attempt;
  const state = workComposerOf(work);
  const { text, note } = state;
  const sending: WorkSend = { kind: 'sending', attempt };
  patchWorkComposer(work, { send: sending });
  const files = await readFiles(state);
  if (files === null) {
    patchWorkComposer(work, unreadable(state, delivery));
    return;
  }
  const write = () =>
    note === null
      ? client.reply({ ref: work, sourceKey, replyKey, text, files, requestKey })
      : client.decide({
          ref: work,
          requestId: note.requestId,
          decision: decisionFrom(note, text),
          requestKey,
        });
  const outcome = await (repeated ? outcomeOfRepeat(write) : outcomeOf(write));
  if (workComposerOf(work).send !== sending) {
    return;
  }
  if (outcome.kind === 'done') {
    settle(opened, state);
    return;
  }
  patchWorkComposer(work, {
    send: outcome.kind === 'uncertain' ? { ...outcome, attempt, check: 'none' } : outcome,
  });
};

export const submitWork = async (opened: OpenedWork, shown: Shown): Promise<void> => {
  const state = workComposerOf(opened.work);
  const { detail } = shown;
  if (detail === null || !isUnlocked(state) || !canDeliver(state, shown)) {
    return;
  }
  await deliver(opened, {
    attempt: { requestKey: crypto.randomUUID() },
    sourceKey: detail.sourceKey,
    replyKey: detail.replyKey,
    repeated: false,
  });
};

export const canResend = (state: WorkComposerState, shown: Shown): boolean =>
  state.send.kind === 'uncertain' &&
  state.send.check === 'missing' &&
  state.lostFiles.length === 0 &&
  canDeliver(state, shown);

export const resendWork = async (opened: OpenedWork, shown: Shown): Promise<void> => {
  const state = workComposerOf(opened.work);
  const { detail } = shown;
  if (detail === null || state.send.kind !== 'uncertain' || !canResend(state, shown)) {
    return;
  }
  const { attempt } = state.send;
  await deliver(opened, {
    attempt,
    sourceKey: detail.sourceKey,
    replyKey: detail.replyKey,
    repeated: true,
  });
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
  const checking: WorkSend = { ...send, check: 'checking' };
  patchWorkComposer(work, { send: checking });
  const detail = await watcher.reread();
  if (workComposerOf(work).send !== checking) {
    return;
  }
  if (detail === null) {
    patchWorkComposer(work, { send: { ...send, check: 'failed' } });
    return;
  }
  if (settleIfDelivered(opened, detail)) {
    return;
  }
  patchWorkComposer(work, {
    send: {
      ...send,
      check: isNoteStale(workComposerOf(work).note, detail) ? 'gone' : 'missing',
    },
  });
};
