import type { AgentWorkDetail, AgentWorkUpload } from '@relay/shared';
import { showToast } from '../../../state/toast-store';
import type { WorkState } from '../live/work-state';
import { markDecided } from '../requests/decide';
import type { OpenedWork } from '../work-context';
import { feedMarkOf, type SentWork, wasDelivered } from '../write/delivered';
import { outcomeOf } from '../write/write-outcome';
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

export const DELIVERED_TEXT = 'Správa dorazila.';
const UNREADABLE_FILE = 'Súbor sa nepodarilo prečítať. Odstráň ho a prilož znova.';

const sentOf = ({ text, files, lostFiles }: WorkComposerState): SentWork => ({
  text,
  fileNames: [...lostFiles, ...files.map(({ name }) => name)],
});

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

const deliver = async (
  opened: OpenedWork,
  attempt: WorkAttempt,
  { replyKey }: AgentWorkDetail,
): Promise<void> => {
  const { work, client } = opened;
  const state = workComposerOf(work);
  const { text, note } = state;
  const { requestKey } = attempt;
  const sending: WorkSend = { kind: 'sending', attempt };
  patchWorkComposer(work, { send: sending });
  const files = await readFiles(state);
  if (files === null) {
    patchWorkComposer(work, { send: { kind: 'failed', message: UNREADABLE_FILE } });
    return;
  }
  const outcome = await outcomeOf(() =>
    note === null
      ? client.reply({ ref: work, replyKey, text, files, requestKey })
      : client.decide({
          ref: work,
          requestId: note.requestId,
          decision: decisionFrom(note, text),
          requestKey,
        }),
  );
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
  const attempt = {
    requestKey: crypto.randomUUID(),
    ...feedMarkOf(detail.entries, sentOf(state)),
  };
  await deliver(opened, attempt, detail);
};

export const resendWork = async (opened: OpenedWork, shown: Shown): Promise<void> => {
  const state = workComposerOf(opened.work);
  if (state.send.kind !== 'uncertain' || state.send.check !== 'missing') {
    return;
  }
  const { detail } = shown;
  if (detail === null || state.lostFiles.length > 0 || !canDeliver(state, shown)) {
    return;
  }
  await deliver(opened, state.send.attempt, detail);
};

export const settleIfDelivered = (opened: OpenedWork, detail: AgentWorkDetail): boolean => {
  const state = workComposerOf(opened.work);
  const { send } = state;
  if (send.kind !== 'uncertain') {
    return false;
  }
  if (!wasDelivered(detail.entries, sentOf(state), send.attempt)) {
    return false;
  }
  clearWorkComposer(opened.work);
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
