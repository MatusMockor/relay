import {
  cancelSwipe,
  endSwipe,
  moveSwipe,
  startSwipe,
  type SwipeState,
  swipeLock,
  swipeResult,
} from '@relay/client/mobile';
import { describe, expect, it } from 'vitest';

const IDLE: SwipeState = { phase: 'idle', dx: 0 };
const PENDING: SwipeState = { phase: 'pending', dx: 0 };
const SCROLLING: SwipeState = { phase: 'scrolling', dx: 0 };
const swiping = (dx: number): SwipeState => ({ phase: 'swiping', dx });

describe('swipeLock', () => {
  it.each([
    [11, 9, 'scroll'],
    [10, 9, null],
    [16, 9, 'swipe'],
    [-16, 9, 'swipe'],
    [10, 0, null],
    [3, 11, 'scroll'],
    [12, 11, 'scroll'],
    [0, 0, null],
  ])('a move of %i, %i locks to %s', (dx, dy, lock) => {
    expect(swipeLock(dx, dy)).toBe(lock);
  });
});

describe('swipeResult', () => {
  it.each([
    [117, 390, 'done'],
    [116, 390, null],
    [-117, 390, 'remind'],
    [-116, 390, null],
    [0, 390, null],
    [96, 300, 'done'],
    [95, 300, null],
    [-96, 300, 'remind'],
  ])('%i px of a %i px row gives %s', (dx, width, result) => {
    expect(swipeResult(dx, width)).toBe(result);
  });
});

describe('swipe states', () => {
  it('ignores touches that start within 24 px of the left edge', () => {
    expect(startSwipe(0)).toEqual(IDLE);
    expect(startSwipe(23.9)).toEqual(IDLE);
    expect(startSwipe(24)).toEqual(PENDING);
    expect(moveSwipe(startSwipe(10), 200, 0)).toEqual(IDLE);
  });

  it.each([
    [10, 0, PENDING],
    [11, 0, swiping(11)],
    [-11, 0, swiping(-11)],
    [0, 10, PENDING],
    [0, 11, SCROLLING],
    [0, -11, SCROLLING],
    [15, 10, SCROLLING],
    [16, 10, swiping(16)],
    [18, 12, SCROLLING],
    [19, 12, swiping(19)],
  ])('moves a pending touch by %i, %i', (dx, dy, state) => {
    expect(moveSwipe(PENDING, dx, dy)).toEqual(state);
  });

  it('keeps a diagonal start scrolling after the drag straightens', () => {
    const diagonal = moveSwipe(PENDING, 11, 9);

    expect(diagonal).toEqual(SCROLLING);
    expect(moveSwipe(diagonal, 30, 9)).toEqual(SCROLLING);
    expect(endSwipe(moveSwipe(diagonal, 300, 9), 390).result).toBeNull();
  });

  it('follows the finger in both directions after the horizontal lock', () => {
    expect(moveSwipe(swiping(40), 90, 200)).toEqual(swiping(90));
    expect(moveSwipe(swiping(40), -5, 0)).toEqual(swiping(-5));
  });

  it('never turns scrolling or a cancelled swipe into a swipe', () => {
    expect(moveSwipe(SCROLLING, 300, 0)).toEqual(SCROLLING);
    expect(cancelSwipe()).toEqual(IDLE);
    expect(moveSwipe(cancelSwipe(), 300, 0)).toEqual(IDLE);
  });

  it.each([
    [swiping(120), 90, 0, null],
    [swiping(90), 120, 0, 'done'],
    [swiping(-90), -120, 0, 'remind'],
    [PENDING, 117, 0, 'done'],
    [PENDING, 117, 90, null],
    [PENDING, 10, 0, null],
    [SCROLLING, 200, 0, null],
  ] as const)('decides %j by its release at %i, %i', (state, dx, dy, result) => {
    expect(endSwipe(moveSwipe(state, dx, dy), 390).result).toBe(result);
  });

  it('returns a result only for a swipe past the commit distance', () => {
    expect(endSwipe(swiping(117), 390)).toEqual({ state: IDLE, result: 'done' });
    expect(endSwipe(swiping(-117), 390)).toEqual({ state: IDLE, result: 'remind' });
    expect(endSwipe(swiping(116), 390)).toEqual({ state: IDLE, result: null });
    expect(endSwipe({ phase: 'pending', dx: 200 }, 390)).toEqual({ state: IDLE, result: null });
    expect(endSwipe({ phase: 'scrolling', dx: 200 }, 390)).toEqual({ state: IDLE, result: null });
    expect(endSwipe(IDLE, 390)).toEqual({ state: IDLE, result: null });
  });
});
