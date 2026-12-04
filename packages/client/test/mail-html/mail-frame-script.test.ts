import { MAIL_FRAME_SCRIPT } from '@relay/client/mail-html';
import { afterEach, describe, expect, it, vi } from 'vitest';

interface HeightMessage {
  readonly type: string;
  readonly value: unknown;
}

type Callback = () => void;

const run = (script: string): void => {
  const evaluate: unknown = Reflect.get(window, 'eval');
  expect(evaluate).toBeTypeOf('function');
  Reflect.apply(evaluate as (source: string) => unknown, window, [script]);
};

const bridge = () => {
  const postMessage = vi.fn<(message: string) => void>();
  vi.stubGlobal('ReactNativeWebView', { postMessage });
  return postMessage;
};

const messagesOf = (postMessage: ReturnType<typeof bridge>): HeightMessage[] =>
  postMessage.mock.calls.map(([message]) => JSON.parse(message) as HeightMessage);

const frames = () => {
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

const resizeObservers = () => {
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

const restores: Callback[] = [];

const clobber = (target: object, name: string): void => {
  const original = Object.getOwnPropertyDescriptor(target, name);
  Object.defineProperty(target, name, { configurable: true, value: document.createElement('img') });
  restores.push(() => {
    Reflect.deleteProperty(target, name);
    if (original === undefined) {
      return;
    }
    Object.defineProperty(target, name, original);
  });
};

describe('mail frame script', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    restores.splice(0).forEach((restore) => {
      restore();
    });
    document.body.innerHTML = '';
  });

  it('posts the content height through the WebView bridge', () => {
    const postMessage = bridge();
    document.body.innerHTML = '<p>Ahoj</p>';

    run(MAIL_FRAME_SCRIPT);

    expect(postMessage).toHaveBeenCalledTimes(1);
    const [message] = messagesOf(postMessage);
    expect(message?.type).toBe('height');
    expect(message?.value).toBeTypeOf('number');
  });

  it('measures once per frame and only posts a changed height', () => {
    const postMessage = bridge();
    const frame = frames();
    const observer = resizeObservers();
    run(MAIL_FRAME_SCRIPT);
    expect(postMessage).toHaveBeenCalledTimes(1);

    observer.notify();
    observer.notify();
    observer.notify();
    expect(frame.pending()).toBe(1);
    frame.flush();
    expect(postMessage).toHaveBeenCalledTimes(1);

    vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(420);
    observer.notify();
    frame.flush();
    expect(messagesOf(postMessage).at(-1)).toStrictEqual({ type: 'height', value: 420 });
  });

  it('still measures when mail elements shadow document and window members', () => {
    const postMessage = bridge();
    ['body', 'documentElement', 'images', 'readyState', 'addEventListener'].forEach((name) => {
      clobber(document, name);
    });
    clobber(window, 'addEventListener');

    run(MAIL_FRAME_SCRIPT);

    expect(messagesOf(postMessage)).toStrictEqual([{ type: 'height', value: 0 }]);
  });

  it('never navigates or loads anything', () => {
    ['location', 'fetch', 'XMLHttpRequest', 'open('].forEach((word) => {
      expect(MAIL_FRAME_SCRIPT).not.toContain(word);
    });
  });
});
