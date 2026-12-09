import { startsAtEdge, swipeLock, swipeResult } from '@relay/client/mobile';
import { describe, expect, it } from 'vitest';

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

  it.each([
    [10, 0, null],
    [11, 0, 'swipe'],
    [-11, 0, 'swipe'],
    [0, 10, null],
    [0, 11, 'scroll'],
    [0, -11, 'scroll'],
    [15, 10, 'scroll'],
    [16, 10, 'swipe'],
    [18, 12, 'scroll'],
    [19, 12, 'swipe'],
  ])('locks a pending touch moved by %i, %i to %s', (dx, dy, lock) => {
    expect(swipeLock(dx, dy)).toBe(lock);
  });
});

describe('swipe start', () => {
  it.each([
    [0, true],
    [23, true],
    [24, false],
    [25, false],
  ])('a touch that starts at %i px is at the left edge: %s', (x, edge) => {
    expect(startsAtEdge(x)).toBe(edge);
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
