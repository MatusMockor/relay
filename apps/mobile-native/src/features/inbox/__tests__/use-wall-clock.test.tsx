import { act, renderHook } from '@testing-library/react-native';
import { useWallClock } from '../use-wall-clock';

describe('useWallClock', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('moves to the new day at the local day boundary', async () => {
    const lateEvening = new Date(2026, 11, 4, 23, 59, 30);
    jest.useFakeTimers({ now: lateEvening });
    const { result } = await renderHook(() => useWallClock());

    expect(result.current.getDate()).toBe(4);

    await act(() => {
      jest.advanceTimersByTime(60_000);
    });

    expect(result.current.getDate()).toBe(5);
  });
});
