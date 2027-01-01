import { describeError, isChatDeliveryUncertain } from '@relay/client';
import { type AgentWorkRef, MAX_AGENT_WORK_TEXT, type NewAgentWork } from '@relay/shared';
import type { AgentWorkClient } from '../../agent-work/agent-work-client';
import { sentFileOf } from '../../sent-files/sent-files';
import { filesOfAttempt, missingFiles } from '../files/sent-files';
import type { AgentAttempt } from '../state/new-work-draft';
import { isRepeatExpired } from './repeat-limit';
import {
  beginAttempt,
  doubtAttempt,
  failAttempt,
  finishWriting,
  isReadyToSend,
  newWork,
  type NewWorkState,
  repeatAttempt,
} from '../state/new-work-store';

export type AgentTarget = { readonly sourceKey: string } & (
  | { readonly source: 'hermes'; readonly profile: string }
  | { readonly source: 'paperclip'; readonly companyId: string; readonly agentId: string }
);

export interface StartDeps {
  readonly client: Pick<AgentWorkClient, 'start'>;
  readonly onStarted: (ref: AgentWorkRef) => void;
  readonly onProblem: (source: AgentAttempt['source']) => void;
}

export interface SendingMoment {
  readonly now: Date;
  readonly knownRuns: readonly string[];
}

const workOf = (attempt: AgentAttempt, { text, files }: NewWorkState): NewAgentWork => {
  const content = { text, files: filesOfAttempt(attempt, files) };
  if (attempt.source === 'hermes') {
    return { source: 'hermes', profile: attempt.profile, ...content };
  }
  const { companyId, agentId } = attempt;
  return { source: 'paperclip', companyId, agentId, ...content };
};

const isCurrent = ({ requestKey }: AgentAttempt): boolean => {
  const { attempt } = newWork();
  return attempt !== null && attempt.source !== 't3' && attempt.requestKey === requestKey;
};

type WorkProblem =
  | { readonly status: 'uncertain'; readonly message: string | null }
  | { readonly status: 'failed'; readonly message: string };

type WorkAnswer = { readonly status: 'done'; readonly value: AgentWorkRef } | WorkProblem;

const REPEAT_REFUSED = 'O prvom odoslaní stále nevieme, či vyšlo. Ďalšie nevyšlo.';

const settleFirst = ({ status, message }: WorkProblem): void => {
  if (status === 'uncertain') {
    doubtAttempt(message);
    return;
  }
  failAttempt(message);
};

const settleRepeated = ({ status, message }: WorkProblem): void => {
  doubtAttempt(status === 'uncertain' ? message : `${REPEAT_REFUSED} ${message}`);
};

const answerTo = async (
  attempt: AgentAttempt,
  client: StartDeps['client'],
): Promise<WorkAnswer> => {
  try {
    const work = workOf(attempt, newWork());
    const { requestKey, sourceKey } = attempt;
    return await client.start({ work, requestKey, sourceKey });
  } catch (error) {
    return isChatDeliveryUncertain(error)
      ? { status: 'uncertain', message: null }
      : { status: 'failed', message: describeError(error) };
  }
};

const send = async (
  attempt: AgentAttempt,
  { client, onProblem, onStarted }: StartDeps,
  settle: (problem: WorkProblem) => void,
): Promise<void> => {
  const answer = await answerTo(attempt, client);
  if (!isCurrent(attempt)) {
    return;
  }
  if (answer.status === 'done') {
    finishWriting();
    onStarted(answer.value);
    return;
  }
  settle(answer);
  onProblem(attempt.source);
};

export const startAgentWork = async (
  target: AgentTarget,
  { now, knownRuns }: SendingMoment,
  deps: StartDeps,
): Promise<void> => {
  const state = newWork();
  if (!isReadyToSend(state, MAX_AGENT_WORK_TEXT)) {
    return;
  }
  const attempt: AgentAttempt = {
    ...target,
    requestKey: crypto.randomUUID(),
    sentAt: now.toISOString(),
    files: state.files.map(sentFileOf),
    knownRuns: [...knownRuns],
  };
  beginAttempt(attempt);
  await send(attempt, deps, settleFirst);
};

export const resendAgentWork = async (now: Date, deps: StartDeps): Promise<void> => {
  const state = newWork();
  const { attempt, phase } = state;
  if (attempt === null || attempt.source === 't3' || phase.kind !== 'uncertain') {
    return;
  }
  if (phase.check.kind !== 'done' || missingFiles(state).length > 0) {
    return;
  }
  if (isRepeatExpired(attempt, now)) {
    doubtAttempt(null);
    return;
  }
  repeatAttempt();
  await send(attempt, deps, settleRepeated);
};
