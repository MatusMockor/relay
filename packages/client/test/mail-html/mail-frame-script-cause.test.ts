import { MAIL_FRAME_SCRIPT } from '@relay/client/mail-html';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  bridge,
  contentHeights,
  frames,
  messagesOf,
  resizeObservers,
  resizeViewport,
  run,
  scrollHeight,
  viewportHeight,
} from '../support/frame-script-harness';

const started = () => {
  const postMessage = bridge();
  const frame = frames();
  const observer = resizeObservers();
  const content = contentHeights();
  return { postMessage, frame, observer, content };
};

describe('mail frame script report causes', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('reports a viewport resize without a content change as a resize', () => {
    const { postMessage, frame, observer, content } = started();
    viewportHeight(80);
    content.set(160);
    run(MAIL_FRAME_SCRIPT);

    content.set(320);
    resizeViewport(160);
    observer.notify();
    frame.flush();

    expect(messagesOf(postMessage)).toStrictEqual([
      { type: 'height', value: 160, cause: 'content' },
      { type: 'height', value: 320, cause: 'resize' },
    ]);
  });

  it('reports an image load as a content change even when the viewport changed', () => {
    document.body.innerHTML = '<img alt="logo">';
    const { postMessage, frame, content } = started();
    viewportHeight(80);
    content.set(160);
    run(MAIL_FRAME_SCRIPT);

    viewportHeight(160);
    content.set(400);
    document.querySelector('img')?.dispatchEvent(new Event('load'));
    frame.flush();

    expect(messagesOf(postMessage).at(-1)).toStrictEqual({
      type: 'height',
      value: 400,
      cause: 'content',
    });
  });

  it('reports a content resize with an unchanged viewport as content', () => {
    const { postMessage, frame, observer, content } = started();
    viewportHeight(300);
    content.set(300);
    run(MAIL_FRAME_SCRIPT);

    content.set(520);
    observer.notify();
    frame.flush();

    expect(messagesOf(postMessage).at(-1)).toStrictEqual({
      type: 'height',
      value: 520,
      cause: 'content',
    });
  });

  it('reports a box-only content change after the view took its height as content', () => {
    const { postMessage, frame, observer, content } = started();
    viewportHeight(80);
    content.set(400);
    run(MAIL_FRAME_SCRIPT);

    resizeViewport(400);
    frame.flush();
    content.set(520);
    observer.notify();
    frame.flush();

    expect(messagesOf(postMessage)).toStrictEqual([
      { type: 'height', value: 400, cause: 'content' },
      { type: 'height', value: 520, cause: 'content' },
    ]);
  });

  it('reports a box-only content change as content when no viewport resize came first', () => {
    const { postMessage, frame, observer, content } = started();
    viewportHeight(80);
    content.set(400);
    run(MAIL_FRAME_SCRIPT);

    viewportHeight(400);
    content.set(520);
    observer.notify();
    frame.flush();

    expect(messagesOf(postMessage).at(-1)).toStrictEqual({
      type: 'height',
      value: 520,
      cause: 'content',
    });
  });

  it('never reports a resize below the viewport, so a viewport flip-flop stops', () => {
    const { postMessage, frame, observer, content } = started();
    viewportHeight(80);
    scrollHeight(952);
    content.set(952);
    run(MAIL_FRAME_SCRIPT);

    content.set(80);
    resizeViewport(952);
    observer.notify();
    frame.flush();

    expect(messagesOf(postMessage)).toStrictEqual([
      { type: 'height', value: 952, cause: 'content' },
    ]);
  });

  it('measures content that overflows the html box', () => {
    const { postMessage, content } = started();
    viewportHeight(300);
    scrollHeight(900);
    content.set(200);

    run(MAIL_FRAME_SCRIPT);

    expect(messagesOf(postMessage)).toStrictEqual([
      { type: 'height', value: 900, cause: 'content' },
    ]);
  });
});
