import type { AgentRun, AgentRunNeed, AgentRunState } from '@relay/shared/domain';
import { toIso } from '../core/timestamp';
import type { PaperclipExecution, PaperclipLiveRun } from './paperclip-schemas';

type LiveFacts = Pick<AgentRun, 'state' | 'detail' | 'need' | 'quiet' | 'startedAt' | 'attempt'>;

const WAITING: Readonly<Record<string, AgentRunNeed['kind']>> = {
  waiting_for_answer: 'question',
  waiting_for_access: 'permission',
};

interface Executing {
  readonly execution?: PaperclipExecution;
}

const needKindOf = ({ execution }: Executing): AgentRunNeed['kind'] | null =>
  WAITING[execution?.phase ?? ''] ?? null;

export const liveStateOf = (run: Executing): AgentRunState => {
  if (needKindOf(run) !== null) {
    return 'needsMe';
  }
  return run.execution?.recoveryOwner === 'board' ? 'failed' : 'working';
};

const quietOf = ({ outputSilence }: PaperclipLiveRun): AgentRun['quiet'] => {
  const since = outputSilence?.silenceStartedAt;
  const level = outputSilence?.level;
  if (!since || (level !== 'suspicious' && level !== 'critical')) {
    return null;
  }
  return { since: toIso(since), level };
};

const attemptOf = ({ continuationAttempt }: PaperclipLiveRun): number | null =>
  continuationAttempt && continuationAttempt > 1 ? continuationAttempt : null;

const detailOf = ({ status }: PaperclipLiveRun, state: AgentRunState): string | null => {
  if (state === 'failed') {
    return 'Beh treba obnoviť ručne';
  }
  return status === 'queued' ? 'V poradí' : null;
};

export const liveFactsOf = (run: PaperclipLiveRun): LiveFacts => {
  const state = liveStateOf(run);
  const kind = needKindOf(run);
  return {
    state,
    detail: detailOf(run, state),
    need: kind === null ? null : { kind, text: null, expiresAt: null },
    quiet: state === 'working' ? quietOf(run) : null,
    startedAt: run.startedAt ? toIso(run.startedAt) : null,
    attempt: attemptOf(run),
  };
};
