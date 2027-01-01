import { describeError, isChatDeliveryUncertain } from '@relay/client';
import { type AgentWorkRef, MAX_AGENT_WORK_TEXT, type NewAgentWork } from '@relay/shared';
import type { AgentWorkClient } from '../../agent-work/agent-work-client';
import type { AgentAttempt } from '../state/new-work-draft';
import {
  beginAttempt,
  doubtAttempt,
  failAttempt,
  finishWriting,
  isReadyToSend,
  newWork,
  type NewWorkState,
} from '../state/new-work-store';

export type AgentTarget =
  | { readonly source: 'hermes'; readonly profile: string }
  | { readonly source: 'paperclip'; readonly companyId: string; readonly agentId: string };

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
  const content = { text, files: [...files] };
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

const settleProblem = (problem: WorkProblem): void => {
  if (problem.status === 'uncertain') {
    doubtAttempt(problem.message);
    return;
  }
  failAttempt(problem.message);
};

const answerTo = async (
  attempt: AgentAttempt,
  client: StartDeps['client'],
): Promise<WorkAnswer> => {
  try {
    const work = workOf(attempt, newWork());
    return await client.start({ work, requestKey: attempt.requestKey });
  } catch (error) {
    return isChatDeliveryUncertain(error)
      ? { status: 'uncertain', message: null }
      : { status: 'failed', message: describeError(error) };
  }
};

const send = async (
  attempt: AgentAttempt,
  { client, onProblem, onStarted }: StartDeps,
): Promise<void> => {
  beginAttempt(attempt);
  const answer = await answerTo(attempt, client);
  if (!isCurrent(attempt)) {
    return;
  }
  if (answer.status === 'done') {
    finishWriting();
    onStarted(answer.value);
    return;
  }
  settleProblem(answer);
  onProblem(attempt.source);
};

export const hasLostFiles = ({ attempt, files }: NewWorkState): boolean =>
  attempt !== null && attempt.source !== 't3' && attempt.fileNames.length !== files.length;

export const startAgentWork = async (
  target: AgentTarget,
  { now, knownRuns }: SendingMoment,
  deps: StartDeps,
): Promise<void> => {
  const state = newWork();
  if (!isReadyToSend(state, MAX_AGENT_WORK_TEXT)) {
    return;
  }
  await send(
    {
      ...target,
      requestKey: crypto.randomUUID(),
      sentAt: now.toISOString(),
      fileNames: state.files.map(({ name }) => name),
      knownRuns: [...knownRuns],
    },
    deps,
  );
};

export const resendAgentWork = async (deps: StartDeps): Promise<void> => {
  const state = newWork();
  const { attempt, phase } = state;
  if (attempt === null || attempt.source === 't3' || phase.kind !== 'uncertain') {
    return;
  }
  if (phase.check.kind !== 'done' || hasLostFiles(state)) {
    return;
  }
  await send(attempt, deps);
};
