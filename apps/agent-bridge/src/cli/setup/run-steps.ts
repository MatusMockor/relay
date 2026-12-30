import { type CliContext, ExitCode } from '../cli-context';
import { reportFailure } from '../report-failure';
import { InterruptedBySignalError, interruptible } from './interruption';
import type { SetupStep, StepOutcome, StepReport } from './setup-step';

export interface StepsResult {
  readonly reports: readonly StepReport[];
  readonly wasInterrupted: boolean;
}

interface StepAttempt {
  readonly outcome: StepOutcome;
  readonly endsSetup: boolean;
}

const describeStop = (error: unknown, context: CliContext): StepAttempt => {
  if (error instanceof InterruptedBySignalError) {
    return { outcome: 'unconfirmed', endsSetup: true };
  }
  if (reportFailure(context, error) === ExitCode.cancelled) {
    return { outcome: 'skipped', endsSetup: true };
  }
  return { outcome: 'failed', endsSetup: false };
};

const attempt = async (step: SetupStep, context: CliContext): Promise<StepAttempt> => {
  try {
    return {
      outcome: await interruptible(context.signals, () => step.run()),
      endsSetup: false,
    };
  } catch (error) {
    return describeStop(error, context);
  }
};

export const skipSteps = (steps: readonly SetupStep[]): StepReport[] =>
  steps.map((step) => ({ step, outcome: 'skipped' }));

export const runSteps = async (
  steps: readonly SetupStep[],
  context: CliContext,
): Promise<StepsResult> => {
  const reports: StepReport[] = [];
  for (const [index, step] of steps.entries()) {
    const { outcome, endsSetup } = await attempt(step, context);
    reports.push({ step, outcome });
    if (endsSetup) {
      return { reports: [...reports, ...skipSteps(steps.slice(index + 1))], wasInterrupted: true };
    }
  }
  return { reports, wasInterrupted: false };
};
