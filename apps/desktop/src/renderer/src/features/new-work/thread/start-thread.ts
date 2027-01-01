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
  readonly onProblem: (reason: LauncherFailure['reason'] | null) => void;
}

export interface ThreadPlan {
  readonly choice: LauncherChoice;
  readonly project: LaunchProjectOption;
}

const EARLIER_TEXT = 'Vlákno z tohto zadania už beží.';

const REPEAT_REFUSED = 'O prvom pokuse stále nevieme, či vlákno vzniklo. Ďalší nevyšiel.';

const NOT_STARTED_TEXT = 'Vlákno sa v T3 Code nenašlo. Môžeš ho spustiť znova.';

const instruction = (now: Date): LauncherOwnSource => {
  const { text, writingId } = newWork();
  return { kind: 'own', id: writingId, text, writtenAt: now.toISOString() };
};

const isCurrent = (writingId: string): boolean => {
  const { attempt, writingId: current } = newWork();
  return attempt?.source === 't3' && current === writingId;
};

const settleFailure = (failure: LauncherFailure, repeat: boolean): void => {
  if (failure.reason === 'uncertain') {
    doubtAttempt(null);
    return;
  }
  if (repeat) {
    doubtAttempt(`${REPEAT_REFUSED} ${launchFailureText(failure)}`);
    return;
  }
  failAttempt(launchFailureText(failure), failure.reason);
};

const settleError = (error: unknown, repeat: boolean): void => {
  if (repeat || isChatDeliveryUncertain(error)) {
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
  const settle = (finish: () => void, reason: LauncherFailure['reason'] | null = null): void => {
    if (!isCurrent(source.id)) {
      return;
    }
    finish();
    onProblem(reason);
  };
  try {
    const { draftId } = await client.open(source);
    const { outcome, choiceSaved } = await client.launch({
      draftId,
      choice,
      remember: true,
      repeat,
    });
    if (outcome.status !== 'started') {
      settle(() => {
        settleFailure(outcome, repeat);
      }, outcome.reason);
      return;
    }
    if (isCurrent(source.id)) {
      finishWriting();
    }
    const text = outcome.isEarlier === true ? EARLIER_TEXT : startedText(project);
    onStarted({ text, url: outcome.url, choiceSaved });
  } catch (error) {
    settle(() => {
      settleError(error, repeat);
    });
  }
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
  const source = instruction(now);
  showCheck({ kind: 'checking' });
  try {
    const { draftId } = await client.open(source);
    const { started, unsettled } = await client.reconcile(draftId);
    if (!isCurrent(source.id)) {
      return;
    }
    if (unsettled !== null) {
      showCheck({ kind: 'done', found: [] });
      return;
    }
    if (started === null) {
      failAttempt(NOT_STARTED_TEXT);
      return;
    }
    finishWriting();
    onStarted({ text: EARLIER_TEXT, ...started });
  } catch (error) {
    if (isCurrent(source.id)) {
      showCheck({ kind: 'failed', message: errorText(error) });
    }
  }
};
