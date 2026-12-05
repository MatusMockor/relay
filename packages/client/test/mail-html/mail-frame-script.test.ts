import { MAIL_FRAME_SCRIPT } from '@relay/client/mail-html';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  bridge,
  type Callback,
  contentHeights,
  frames,
  messagesOf,
  resizeObservers,
  run,
  scrollHeight,
  viewportHeight,
} from '../support/frame-script-harness';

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
    const content = contentHeights();
    run(MAIL_FRAME_SCRIPT);
    expect(postMessage).toHaveBeenCalledTimes(1);

    observer.notify();
    observer.notify();
    observer.notify();
    expect(frame.pending()).toBe(1);
    frame.flush();
    expect(postMessage).toHaveBeenCalledTimes(1);

    content.set(420);
    observer.notify();
    frame.flush();
    expect(messagesOf(postMessage).at(-1)).toStrictEqual({
      type: 'height',
      value: 420,
      cause: 'content',
    });
  });

  it('measures the content, not the viewport it fills', () => {
    const postMessage = bridge();
    viewportHeight(900);
    scrollHeight(900);
    contentHeights().set(212.4);

    run(MAIL_FRAME_SCRIPT);

    expect(messagesOf(postMessage)).toStrictEqual([
      { type: 'height', value: 213, cause: 'content' },
    ]);
  });

  it('keeps html and body at their content height whatever the mail asks for', () => {
    bridge();
    document.documentElement.setAttribute('style', 'height:100% !important');
    document.body.setAttribute('style', 'min-height:100vh !important;height:100%');

    run(MAIL_FRAME_SCRIPT);

    [document.documentElement, document.body].forEach((element) => {
      expect(element.style.getPropertyValue('height')).toBe('auto');
      expect(element.style.getPropertyPriority('height')).toBe('important');
      expect(element.style.getPropertyValue('min-height')).toBe('0');
      expect(element.style.getPropertyPriority('min-height')).toBe('important');
    });
    document.documentElement.removeAttribute('style');
    document.body.removeAttribute('style');
  });

  it('still measures when mail elements shadow document and window members', () => {
    const postMessage = bridge();
    ['body', 'documentElement', 'images', 'readyState', 'addEventListener'].forEach((name) => {
      clobber(document, name);
    });
    clobber(window, 'addEventListener');

    run(MAIL_FRAME_SCRIPT);

    expect(messagesOf(postMessage)).toStrictEqual([{ type: 'height', value: 0, cause: 'content' }]);
  });

  it('never navigates or loads anything', () => {
    ['location', 'fetch', 'XMLHttpRequest', 'open('].forEach((word) => {
      expect(MAIL_FRAME_SCRIPT).not.toContain(word);
    });
  });
});
