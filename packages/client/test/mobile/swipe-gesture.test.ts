import { swipeLock, swipeResult } from '@relay/client/mobile';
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
