import type { CorePowerEvent } from '@relay/mobile-core';
import { AppState } from 'react-native';
import { AppStatePower } from '../app-state-power';

describe('AppStatePower', () => {
  const original: unknown = Reflect.get(AppState, 'currentState');

  afterEach(() => {
    Reflect.set(AppState, 'currentState', original);
  });

  it('forwards the app state captured at start', () => {
    Reflect.set(AppState, 'currentState', 'background');
    const posted: CorePowerEvent[] = [];

    const stop = new AppStatePower({ postPower: (event) => posted.push(event) }).start();

    expect(posted).toEqual(['suspend']);
    stop();
  });

  it('does not forward an unknown initial state', () => {
    Reflect.set(AppState, 'currentState', 'unknown');
    const posted: CorePowerEvent[] = [];

    const stop = new AppStatePower({ postPower: (event) => posted.push(event) }).start();

    expect(posted).toEqual([]);
    stop();
  });
});
