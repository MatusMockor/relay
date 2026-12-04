import { MAIL_FRAME_SCRIPT } from '@relay/client/mail-html';
import { afterEach, describe, expect, it, vi } from 'vitest';

interface HeightMessage {
  readonly type: string;
  readonly value: unknown;
}

const run = (script: string): void => {
  const evaluate: unknown = Reflect.get(window, 'eval');
  expect(evaluate).toBeTypeOf('function');
  Reflect.apply(evaluate as (source: string) => unknown, window, [script]);
};

describe('mail frame script', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  it('posts the content height through the WebView bridge', () => {
    const postMessage = vi.fn<(message: string) => void>();
    vi.stubGlobal('ReactNativeWebView', { postMessage });
    document.body.innerHTML = '<p>Ahoj</p>';

    run(MAIL_FRAME_SCRIPT);

    expect(postMessage).toHaveBeenCalledTimes(1);
    const message = JSON.parse(postMessage.mock.calls[0]?.[0] ?? '{}') as HeightMessage;
    expect(message.type).toBe('height');
    expect(message.value).toBeTypeOf('number');
  });

  it('never navigates or loads anything', () => {
    ['location', 'fetch', 'XMLHttpRequest', 'open('].forEach((word) => {
      expect(MAIL_FRAME_SCRIPT).not.toContain(word);
    });
  });
});
