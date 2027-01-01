import { isChatDeliveryUncertain } from '@relay/client';
import {
  type LauncherChoice,
  type LauncherFailure,
  type LauncherLaunchResult,
  type LauncherOutcome,
  type LauncherOwnSource,
  MAX_OWN_INSTRUCTION_LENGTH,
} from '@relay/shared';
import { errorText, launchFailureText, startedText } from '../../launcher/launcher-labels';
import type { LauncherClient } from '../../launcher/launcher-client';
import type { ThreadTarget } from '../state/new-work-draft';
import {
  beginAttempt,
  doubtAttempt,
  failAttempt,
  finishWriting,
  isReadyToSend,
  newWork,
  repeatAttempt,
  showCheck,
} from '../state/new-work-store';

export interface StartedThread {
  readonly text: string;
  readonly url: string;
  readonly choiceSaved: boolean;
}

export interface ThreadDeps {
  readonly client: Pick<LauncherClient, 'open' | 'launch' | 'continueLaunch' | 'reconcile'>;
  readonly now: Date;
  readonly onStarted: (thread: StartedThread) => void;
  readonly onProblem: (reason: LauncherFailure['reason'] | null) => void;
}

export interface ThreadPlan {
  readonly choice: LauncherChoice;
  readonly target: ThreadTarget;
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

type FailedLaunch = Extract<LauncherOutcome, { readonly status: 'failed' }>;

interface Settlement {
  readonly refused: (failure: FailedLaunch) => void;
  readonly broken: (error: unknown) => void;
}

const FIRST: Settlement = {
  refused: (failure) => {
    if (failure.reason === 'uncertain' || failure.mayHaveStarted === true) {
      doubtAttempt(null);
      return;
    }
    failAttempt(launchFailureText(failure), failure.reason);
  },
  broken: (error) => {
    if (isChatDeliveryUncertain(error)) {
      doubtAttempt(null);
      return;
    }
    failAttempt(errorText(error));
  },
};

const REPEATED: Settlement = {
  refused: ({ detail, reason }) => {
    doubtAttempt(reason === 'uncertain' ? null : `${REPEAT_REFUSED} ${detail}`);
  },
  broken: (error) => {
    doubtAttempt(isChatDeliveryUncertain(error) ? null : `${REPEAT_REFUSED} ${errorText(error)}`);
  },
};

const earlierOrStarted = (isEarlier: boolean | undefined, target: ThreadTarget | null): string =>
  isEarlier === true || target === null ? EARLIER_TEXT : startedText(target);

const send = async (
  target: ThreadTarget | null,
  { client, now, onProblem, onStarted }: ThreadDeps,
  request: (draftId: string) => Promise<LauncherLaunchResult>,
  settlement: Settlement,
): Promise<void> => {
  const source = instruction(now);
  const settle = (finish: () => void, reason: LauncherFailure['reason'] | null = null): void => {
    if (!isCurrent(source.id)) {
      return;
    }
    finish();
    onProblem(reason);
  };
  try {
    const { draftId } = await client.open(source);
    const { outcome, choiceSaved } = await request(draftId);
    if (outcome.status !== 'started') {
      settle(() => {
        settlement.refused(outcome);
      }, outcome.reason);
      return;
    }
    if (isCurrent(source.id)) {
      finishWriting();
    }
    const text = earlierOrStarted(outcome.isEarlier, target);
    onStarted({ text, url: outcome.url, choiceSaved });
  } catch (error) {
    settle(() => {
      settlement.broken(error);
    });
  }
};

export const startThread = async (
  { choice, target }: ThreadPlan,
  deps: ThreadDeps,
): Promise<void> => {
  if (!isReadyToSend(newWork(), MAX_OWN_INSTRUCTION_LENGTH)) {
    return;
  }
  beginAttempt({ source: 't3', target });
  await send(
    target,
    deps,
    (draftId) => deps.client.launch({ draftId, choice, remember: true, repeat: false }),
    FIRST,
  );
};

const isThreadUncertain = (): boolean => {
  const { attempt, phase } = newWork();
  return attempt?.source === 't3' && phase.kind === 'uncertain' && phase.check.kind !== 'checking';
};

export const continueThread = async (deps: ThreadDeps): Promise<void> => {
  const { attempt, phase } = newWork();
  if (attempt?.source !== 't3' || phase.kind !== 'uncertain' || phase.check.kind !== 'done') {
    return;
  }
  const { repeatRisk: acceptedRisk = 'none' } = phase.check;
  repeatAttempt();
  await send(
    attempt.target,
    deps,
    (draftId) => deps.client.continueLaunch({ draftId, acceptedRisk }),
    REPEATED,
  );
};

export const checkThread = async ({
  client,
  now,
  onProblem,
  onStarted,
}: ThreadDeps): Promise<void> => {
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
    if (unsettled?.repeatRisk !== undefined) {
      showCheck({ kind: 'done', found: [], repeatRisk: unsettled.repeatRisk });
      return;
    }
    if (unsettled !== null) {
      showCheck({ kind: 'failed', message: unsettled.detail });
      onProblem(unsettled.reason);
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
