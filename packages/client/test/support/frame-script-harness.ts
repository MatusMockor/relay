import { expect, vi } from 'vitest';

export interface HeightMessage {
  readonly type: string;
  readonly value: unknown;
}

export type Callback = () => void;

export const run = (script: string): void => {
  const evaluate: unknown = Reflect.get(window, 'eval');
  expect(evaluate).toBeTypeOf('function');
  Reflect.apply(evaluate as (source: string) => unknown, window, [script]);
};

export const bridge = () => {
  const postMessage = vi.fn<(message: string) => void>();
  vi.stubGlobal('ReactNativeWebView', { postMessage });
  return postMessage;
};

export const messagesOf = (postMessage: ReturnType<typeof bridge>): HeightMessage[] =>
  postMessage.mock.calls.map(([message]) => JSON.parse(message) as HeightMessage);

export const frames = () => {
  const queue: Callback[] = [];
  vi.stubGlobal('requestAnimationFrame', (callback: Callback) => queue.push(callback));
  return {
    pending: () => queue.length,
    flush: () => {
      queue.splice(0).forEach((callback) => {
        callback();
      });
    },
  };
};

export const resizeObservers = () => {
  const callbacks: Callback[] = [];
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: Callback) {
        callbacks.push(callback);
      }

      observe(): void {
        return;
      }
    },
  );
  return {
    notify: () => {
      callbacks.forEach((callback) => {
        callback();
      });
    },
  };
};

export const contentHeights = () => {
  const content = { height: 0 };
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(0, 0, 320, content.height),
  );
  return {
    set: (height: number) => {
      content.height = height;
    },
  };
};

export const viewportHeight = (height: number): void => {
  vi.stubGlobal('innerHeight', height);
};

export const resizeViewport = (height: number): void => {
  viewportHeight(height);
  window.dispatchEvent(new Event('resize'));
};

export const scrollHeight = (height: number): void => {
  vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(height);
};
