import type { CorePowerEvent } from '@relay/mobile-core';
import { AppState } from 'react-native';
import { type ProblemLog, warnInConsole } from './background-time';
import type { SendBackground } from './send-background';
import { SerialSteps } from './serial-steps';

export interface PowerTarget {
  postPower(event: CorePowerEvent): void;
}

export interface AppStatePowerOptions {
  readonly beforeSuspend?: () => Promise<unknown>;
  readonly background?: SendBackground;
  readonly log?: ProblemLog;
}

const powerEventOf = (state: string | null | undefined): CorePowerEvent | null => {
  if (state === 'background') {
    return 'suspend';
  }
  if (state === 'active') {
    return 'resume';
  }
  return null;
};

export class AppStatePower {
  private last: CorePowerEvent | null = null;
  private flushing: Promise<void> | null = null;
  private readonly steps: SerialSteps;
  private readonly log: ProblemLog;

  constructor(
    private readonly target: PowerTarget,
    private readonly options: AppStatePowerOptions = {},
  ) {
    this.log = options.log ?? warnInConsole;
    this.steps = new SerialSteps(this.log);
  }

  start(): () => void {
    this.forward(AppState.currentState);
    const subscription = AppState.addEventListener('change', (state) => {
      this.forward(state);
    });
    return () => {
      subscription.remove();
    };
  }

  private forward(state: string | null | undefined): void {
    const event = powerEventOf(state);
    if (event === null || event === this.last) {
      return;
    }
    this.last = event;
    if (event === 'resume') {
      this.steps.run(() => {
        this.resumeSends();
        this.target.postPower('resume');
      });
      return;
    }
    this.suspend();
  }

  private resumeSends(): void {
    if (this.last !== 'resume') {
      return;
    }
    this.options.background?.resume();
  }

  private suspend(): void {
    const post = (): void => {
      this.target.postPower('suspend');
      this.options.background?.release();
    };
    if (this.options.beforeSuspend === undefined) {
      this.steps.run(post);
      return;
    }
    const flush = this.flushing ?? this.startFlush(this.options.beforeSuspend);
    this.steps.run(async () => {
      await flush;
      post();
    });
  }

  private startFlush(beforeSuspend: () => Promise<unknown>): Promise<void> {
    const flush = new Promise((resolve) => {
      resolve(beforeSuspend());
    }).then(
      () => undefined,
      (error: unknown) => {
        this.log(`Pending sends could not be finished before suspend: ${String(error)}`);
      },
    );
    this.flushing = flush;
    void flush.then(() => {
      if (this.flushing !== flush) {
        return;
      }
      this.flushing = null;
    });
    return flush;
  }
}
