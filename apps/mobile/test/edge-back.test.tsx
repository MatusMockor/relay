import type { ThreadSummary } from '@relay/shared';
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useMobileUi } from '../src/state/mobile-ui-store';
import { actionClient } from './support/action-client';
import { freezeTapClock } from './support/frozen-clock';
import { tap } from './support/mail-list';
import { AT_REST, rowOf, stubRowWidth, swipeLook } from './support/swipe';
import {
  dragEdge,
  edge,
  findInbox,
  layer,
  moveEdgeTo,
  pressEdge,
  queryLayer,
  releaseEdge,
  renderThread,
} from './support/thread-screen';

const FINGER = { pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0 };

const look = () => ({
  x: layer().style.getPropertyValue('--back-x'),
  dragging: layer().dataset.dragging !== undefined,
});

const RESTING = { x: '', dragging: false };

const expectOpen = (): void => {
  expect(queryLayer()).not.toBeNull();
  expect(look()).toEqual(RESTING);
};

describe('going back from the left edge', () => {
  let thread: ThreadSummary;

  beforeEach(async () => {
    stubRowWidth();
    const found = await findInbox(actionClient(), (detail) => !detail.thread.unread);
    thread = found.thread;
    await renderThread(thread.id);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    Reflect.deleteProperty(document, 'visibilityState');
  });

  it('follows the finger and goes back on release', () => {
    pressEdge();
    moveEdgeTo(72);
    expect(look()).toEqual({ x: '60px', dragging: true });
    moveEdgeTo(108);
    expect(look()).toEqual({ x: '96px', dragging: true });
    releaseEdge(108);
    expect(queryLayer()).toBeNull();
    expect(swipeLook(rowOf(thread))).toEqual(AT_REST);
    expect(useMobileUi.getState()).toMatchObject({ tab: 'mail', opened: null });
  });

  it('decides by the release position', () => {
    pressEdge();
    moveEdgeTo(200);
    releaseEdge(107);
    expectOpen();
    pressEdge();
    moveEdgeTo(60);
    releaseEdge(108);
    expect(queryLayer()).toBeNull();
  });

  it('does nothing on a short, vertical, turning or left drag', () => {
    dragEdge(107);
    expectOpen();
    pressEdge();
    moveEdgeTo(14, 340);
    moveEdgeTo(200, 340);
    expect(look()).toEqual(RESTING);
    releaseEdge(200, 340);
    expectOpen();
    pressEdge();
    moveEdgeTo(60);
    moveEdgeTo(140, 420);
    expect(look()).toEqual(RESTING);
    releaseEdge(240, 420);
    expectOpen();
    pressEdge();
    moveEdgeTo(-40);
    releaseEdge(200);
    expectOpen();
  });

  it('ignores other buttons, secondary pointers and drags that start elsewhere', () => {
    pressEdge(24);
    moveEdgeTo(200);
    releaseEdge(200);
    expectOpen();
    [{ button: 2 }, { isPrimary: false }].forEach((other) => {
      fireEvent.pointerDown(edge(), { ...FINGER, ...other, clientX: 12, clientY: 300 });
      moveEdgeTo(200);
      releaseEdge(200);
      expectOpen();
    });
    pressEdge();
    fireEvent.pointerMove(edge(), { ...FINGER, pointerId: 7, clientX: 200, clientY: 300 });
    expectOpen();
    releaseEdge(12);
    expectOpen();
  });

  const interruptions: readonly (readonly [string, () => void])[] = [
    ['pointercancel', () => fireEvent.pointerCancel(edge(), FINGER)],
    ['a lost pointer', () => fireEvent(edge(), lostCapture())],
    ['a window that loses focus', () => fireEvent.blur(window)],
    [
      'a second finger',
      () =>
        fireEvent.pointerDown(layer(), {
          ...FINGER,
          pointerId: 2,
          isPrimary: false,
          clientX: 200,
          clientY: 300,
        }),
    ],
    [
      'a hidden page',
      () => {
        Object.defineProperty(document, 'visibilityState', {
          configurable: true,
          value: 'hidden',
        });
        fireEvent(document, new Event('visibilitychange'));
        Reflect.deleteProperty(document, 'visibilityState');
      },
    ],
  ];

  it.each(interruptions)('returns and never completes after %s', (_name, interrupt) => {
    pressEdge();
    moveEdgeTo(150);
    expect(look().dragging).toBe(true);
    interrupt();
    expectOpen();
    moveEdgeTo(200);
    releaseEdge(200);
    expectOpen();
  });

  it('never completes on a screen that became inert just before the release', () => {
    pressEdge();
    moveEdgeTo(200);
    layer().toggleAttribute('inert', true);
    releaseEdge(200);
    expectOpen();
    layer().toggleAttribute('inert', false);
  });

  it('never acts through an open sheet', async () => {
    tap('Pripomenúť');
    expect(screen.getByRole('dialog')).toBeDefined();
    dragEdge(200);
    expectOpen();
    tap('Zavrieť');
    pressEdge();
    moveEdgeTo(150);
    expect(look().dragging).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Pripomenúť' }));
    await act(() => Promise.resolve());
    expect(look()).toEqual(RESTING);
    releaseEdge(200);
    expectOpen();
  });

  it('blocks the click that follows on the screen below', () => {
    freezeTapClock();
    dragEdge(200);
    expect(queryLayer()).toBeNull();
    fireEvent.click(rowOf(thread), { detail: 1 });
    expect(queryLayer()).toBeNull();
  });

  it('is hidden from assistive technology and holds no controls', () => {
    expect(edge().getAttribute('aria-hidden')).toBe('true');
    expect(edge().childElementCount).toBe(0);
    expect(edge().tabIndex).toBe(-1);
  });
});

const lostCapture = (): Event =>
  new PointerEvent('lostpointercapture', { bubbles: true, pointerId: 1 });
