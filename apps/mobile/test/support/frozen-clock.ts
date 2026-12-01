import { act } from '@testing-library/react';
import { vi } from 'vitest';

export const freezeTapClock = (): void => {
  vi.useFakeTimers({ toFake: ['performance'] });
};

export const freezeEventClock = (): void => {
  vi.spyOn(Event.prototype, 'timeStamp', 'get').mockReturnValue(1_000);
};

export const advanceTapClock = (ms: number): void => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};
