import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo, AppState } from 'react-native';
import { useReducedMotion } from '../use-reduced-motion';

const systemSetting = (reduced: boolean): void => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduced);
};

const emitReduceMotionChanged = (reduced: boolean): void => {
  const call = jest
    .mocked(AccessibilityInfo)
    .addEventListener.mock.calls.findLast(([event]) => event === 'reduceMotionChanged');
  expect(call).toBeDefined();
  const handler = call?.[1];
  if (typeof handler === 'function') {
    handler(reduced);
  }
};

const emitAppActive = (): void => {
  const call = jest
    .mocked(AppState)
    .addEventListener.mock.calls.findLast(([event]) => event === 'change');
  expect(call).toBeDefined();
  call?.[1]('active');
};

describe('useReducedMotion', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('follows the system setting while the app runs', async () => {
    systemSetting(false);
    const { result } = await renderHook(() => useReducedMotion());
    await waitFor(() => {
      expect(result.current).toBe(false);
    });

    await act(() => {
      emitReduceMotionChanged(true);
    });

    expect(result.current).toBe(true);
  });

  it('reads the setting again when the app comes back', async () => {
    systemSetting(false);
    const { result } = await renderHook(() => useReducedMotion());
    await waitFor(() => {
      expect(result.current).toBe(false);
    });
    systemSetting(true);

    await act(() => {
      emitAppActive();
    });

    await waitFor(() => {
      expect(result.current).toBe(true);
    });
  });
});
