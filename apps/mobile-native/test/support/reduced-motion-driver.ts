import { act, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import type { TestInstance } from 'test-renderer';

const isLive = (subscription: unknown): boolean => {
  const remove: unknown = Reflect.get(Object(subscription), 'remove');
  return jest.isMockFunction(remove) && remove.mock.calls.length === 0;
};

export const changeSystemReducedMotion = async (reduced: boolean): Promise<void> => {
  const { calls, results } = jest.mocked(AccessibilityInfo).addEventListener.mock;
  const listeners = calls
    .map(([event, handler], index) => ({ event, handler, live: isLive(results[index]?.value) }))
    .filter(({ event, live }) => event === 'reduceMotionChanged' && live);
  expect(listeners.length).toBeGreaterThan(0);
  await act(() => {
    listeners.forEach(({ handler }) => {
      if (typeof handler === 'function') {
        handler(reduced);
      }
    });
  });
};

export const pause = (ms: number): Promise<void> =>
  act(
    () =>
      new Promise<void>((resolve) => {
        setTimeout(resolve, ms);
      }),
  );

const propsWithEntering = (instance: TestInstance): Record<string, unknown> | null => {
  let fiber: unknown = instance.unstable_fiber;
  while (fiber !== null && fiber !== undefined) {
    const props: unknown = Reflect.get(Object(fiber), 'memoizedProps');
    if (typeof props === 'object' && props !== null && 'entering' in props) {
      return { ...props };
    }
    fiber = Reflect.get(Object(fiber), 'return');
  }
  return null;
};

export const toastMotionOf = async (message: string) => {
  const text = await screen.findByText(message);
  const props = text.parent === null ? null : propsWithEntering(text.parent);
  expect(props).not.toBeNull();
  return { entering: props?.entering, exiting: props?.exiting };
};
