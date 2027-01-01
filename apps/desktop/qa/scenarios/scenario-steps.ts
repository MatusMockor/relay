import type { AppSession } from './app-session';

export interface StepRecorder {
  attempt(label: string, work: () => Promise<void>): Promise<boolean>;
  readonly failures: readonly string[];
}

export type ScenarioStep = readonly [label: string, work: () => Promise<void>];

export const attemptInOrder = async (
  check: StepRecorder,
  steps: readonly ScenarioStep[],
): Promise<boolean> => {
  for (const [label, work] of steps) {
    if (!(await check.attempt(label, work))) {
      return false;
    }
  }
  return true;
};

const LOG_LINES = 14;

const reasonOf = (error: unknown): readonly string[] =>
  (error instanceof Error ? error.message : String(error))
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');

export const stepRecorder = (
  session: AppSession,
  recover: () => Promise<void> = () => Promise.resolve(),
): StepRecorder => {
  const failures: string[] = [];
  return {
    failures,
    attempt: async (label, work) => {
      session.step(label);
      try {
        await work();
        return true;
      } catch (error) {
        const reason = reasonOf(error);
        failures.push(`${label}: ${reason[0] ?? ''}`);
        session.step(`FAILED ${label}: ${reason.slice(0, LOG_LINES).join(' | ')}`);
        await session.screenshot(`${label}-failed`).catch(() => undefined);
        await recover().catch(() => undefined);
        return false;
      }
    },
  };
};
