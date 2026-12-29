import { type CliContext, ExitCode } from '../cli-context';
import { reportFailure } from '../report-failure';
import { interruptible } from './interruption';
import type { SetupStep, StepOutcome, StepReport } from './setup-step';

export interface StepsResult {
  readonly reports: readonly StepReport[];
  readonly wasInterrupted: boolean;
}

const attempt = async (
  step: SetupStep,
  context: CliContext,
): Promise<StepOutcome | 'cancelled'> => {
  try {
    return await interruptible(context.signals, () => step.run());
  } catch (error) {
    return reportFailure(context, error) === ExitCode.cancelled ? 'cancelled' : 'failed';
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
    const outcome = await attempt(step, context);
    if (outcome === 'cancelled') {
      return { reports: [...reports, ...skipSteps(steps.slice(index))], wasInterrupted: true };
    }
    reports.push({ step, outcome });
  }
  return { reports, wasInterrupted: false };
};
