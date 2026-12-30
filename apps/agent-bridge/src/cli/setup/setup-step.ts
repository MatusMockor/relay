export type StepOutcome = 'done' | 'skipped' | 'failed' | 'unconfirmed';

export interface SetupStep {
  readonly title: string;
  readonly later: string;
  run(): Promise<StepOutcome>;
}

export interface StepReport {
  readonly step: SetupStep;
  readonly outcome: StepOutcome;
}
