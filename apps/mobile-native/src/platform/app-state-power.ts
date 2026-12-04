import type { CorePowerEvent } from '@relay/mobile-core';
import { AppState, type AppStateStatus } from 'react-native';

export interface PowerTarget {
  postPower(event: CorePowerEvent): void;
}

const powerEventOf = (state: AppStateStatus): CorePowerEvent | null => {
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

  constructor(private readonly target: PowerTarget) {}

  start(): () => void {
    const subscription = AppState.addEventListener('change', (state) => {
      this.forward(state);
    });
    return () => {
      subscription.remove();
    };
  }

  private forward(state: AppStateStatus): void {
    const event = powerEventOf(state);
    if (event === null || event === this.last) {
      return;
    }
    this.last = event;
    this.target.postPower(event);
  }
}
