import { isChatDeliveryUncertain } from '@relay/client';
import {
  type LauncherChoice,
  type LauncherFailure,
  type LauncherOwnSource,
  type LaunchProjectOption,
  MAX_OWN_INSTRUCTION_LENGTH,
} from '@relay/shared';
import { errorText, launchFailureText, startedText } from '../../launcher/launcher-labels';
import type { LauncherClient } from '../../launcher/launcher-client';
import {
  beginAttempt,
  doubtAttempt,
  failAttempt,
  finishWriting,
  isReadyToSend,
  newWork,
  showCheck,
} from '../state/new-work-store';

export interface StartedThread {
  readonly text: string;
  readonly url: string;
  readonly choiceSaved: boolean;
}

export interface ThreadDeps {
  readonly client: Pick<LauncherClient, 'open' | 'launch' | 'reconcile'>;
  readonly now: Date;
  readonly onStarted: (thread: StartedThread) => void;
  readonly onProblem: () => void;
}

export interface ThreadPlan {
  readonly choice: LauncherChoice;
  readonly project: LaunchProjectOption;
}

const EARLIER_TEXT = 'Vlákno z tohto zadania už beží.';

const NOT_STARTED_TEXT = 'Vlákno sa v T3 Code nenašlo. Môžeš ho spustiť znova.';

const instruction = (now: Date): LauncherOwnSource => {
  const { text, writingId } = newWork();
  return { kind: 'own', id: writingId, text, writtenAt: now.toISOString() };
};

const settleFailure = (failure: LauncherFailure): void => {
  if (failure.reason === 'uncertain') {
    doubtAttempt(null);
    return;
  }
  failAttempt(launchFailureText(failure), failure.reason);
};

const settleError = (error: unknown): void => {
  if (isChatDeliveryUncertain(error)) {
    doubtAttempt(null);
    return;
  }
  failAttempt(errorText(error));
};

const launch = async (
  { choice, project }: ThreadPlan,
  { client, now, onProblem, onStarted }: ThreadDeps,
  repeat: boolean,
): Promise<void> => {
  const source = instruction(now);
  beginAttempt({ source: 't3' });
  try {
    const { draftId } = await client.open(source);
    const { outcome, choiceSaved } = await client.launch({
      draftId,
      choice,
      remember: true,
      repeat,
    });
    if (outcome.status === 'started') {
      const text = outcome.isEarlier === true ? EARLIER_TEXT : startedText(project);
      finishWriting();
      onStarted({ text, url: outcome.url, choiceSaved });
      return;
    }
    settleFailure(outcome);
  } catch (error) {
    settleError(error);
  }
  onProblem();
};

export const startThread = async (plan: ThreadPlan, deps: ThreadDeps): Promise<void> => {
  if (!isReadyToSend(newWork(), MAX_OWN_INSTRUCTION_LENGTH)) {
    return;
  }
  await launch(plan, deps, false);
};

const isThreadUncertain = (): boolean => {
  const { attempt, phase } = newWork();
  return attempt?.source === 't3' && phase.kind === 'uncertain' && phase.check.kind !== 'checking';
};

export const startThreadAnyway = async (plan: ThreadPlan, deps: ThreadDeps): Promise<void> => {
  if (!isThreadUncertain()) {
    return;
  }
  await launch(plan, deps, true);
};

export const checkThread = async ({ client, now, onStarted }: ThreadDeps): Promise<void> => {
  if (!isThreadUncertain()) {
    return;
  }
  showCheck({ kind: 'checking' });
  try {
    const { draftId } = await client.open(instruction(now));
    const { started, unsettled } = await client.reconcile(draftId);
    if (started !== null) {
      finishWriting();
      onStarted({ text: EARLIER_TEXT, ...started });
      return;
    }
    if (unsettled !== null) {
      showCheck({ kind: 'done', found: [] });
      return;
    }
    failAttempt(NOT_STARTED_TEXT);
  } catch (error) {
    showCheck({ kind: 'failed', message: errorText(error) });
  }
};
