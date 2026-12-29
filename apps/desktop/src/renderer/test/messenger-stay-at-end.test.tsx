// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useStayAtEnd } from '../src/features/messenger/list/use-stay-at-end';

const CONTENT_HEIGHT = 1_000;
const TOLERANCE = 60;

function List() {
  const list = useRef<HTMLDivElement>(null);
  useStayAtEnd(list, TOLERANCE);
  return <div ref={list} data-testid="list" />;
}

describe('message list next to a growing composer', () => {
  const resized: (() => void)[] = [];
  const size = { height: 600 };

  beforeEach(() => {
    resized.length = 0;
    size.height = 600;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resized.push(callback);
        }
        observe = () => undefined;
        disconnect = () => undefined;
      },
    );
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => size.height);
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(CONTENT_HEIGHT);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const listAt = (top: number): HTMLElement => {
    const list = render(<List />).getByTestId('list');
    list.scrollTop = top;
    fireEvent.scroll(list);
    return list;
  };

  const resizeTo = (height: number) => {
    act(() => {
      size.height = height;
      resized.forEach((notify) => {
        notify();
      });
    });
  };

  it('keeps the newest message visible when the list gets shorter', () => {
    const list = listAt(400);
    resizeTo(450);
    expect(list.scrollTop).toBe(CONTENT_HEIGHT);
  });

  it('leaves the position of a reader who scrolled up', () => {
    const list = listAt(100);
    resizeTo(450);
    expect(list.scrollTop).toBe(100);
  });

  it('leaves a message it was just moved to when the height changes at the same time', () => {
    const list = listAt(400);
    size.height = 700;
    list.scrollTop = 100;
    fireEvent.scroll(list);
    resizeTo(700);
    expect(list.scrollTop).toBe(100);
  });

  it('keeps the newest message visible when a taller list moves the end', () => {
    const list = listAt(400);
    size.height = 700;
    list.scrollTop = 300;
    resizeTo(700);
    expect(list.scrollTop).toBe(CONTENT_HEIGHT);
  });
});
