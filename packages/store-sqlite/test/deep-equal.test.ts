import { isDeepStrictEqual } from 'node:util';
import { DEFAULT_USER_SETTINGS } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { deepEqual } from '../src/repositories/deep-equal';

const CASES: readonly (readonly [string, unknown, unknown])[] = [
  ['equal primitives', 'a', 'a'],
  ['different primitives', 1, 2],
  ['number and string', 1, '1'],
  ['NaN', Number.NaN, Number.NaN],
  ['signed zeros', 0, -0],
  ['null and an object', null, {}],
  ['null and null', null, null],
  ['null and undefined', null, undefined],
  ['equal arrays', [1, [2, { a: 3 }]], [1, [2, { a: 3 }]]],
  ['arrays of different length', [1, 2], [1, 2, 3]],
  ['reordered arrays', [1, 2], [2, 1]],
  ['an array and an object', [1], { 0: 1 }],
  ['an empty array and an empty object', [], {}],
  ['reordered keys', { a: 1, b: 2 }, { b: 2, a: 1 }],
  ['a missing key', { a: 1 }, { a: 1, b: 2 }],
  ['an undefined key and a missing key', { a: undefined }, {}],
  ['nested difference', { a: { b: [1, 2] } }, { a: { b: [1, 3] } }],
  ['equal settings', DEFAULT_USER_SETTINGS, structuredClone(DEFAULT_USER_SETTINGS)],
  ['changed settings', DEFAULT_USER_SETTINGS, { ...DEFAULT_USER_SETTINGS, density: 'compact' }],
];

describe('deepEqual', () => {
  it.each(CASES)('agrees with isDeepStrictEqual for %s', (_label, left, right) => {
    expect(deepEqual(left, right)).toBe(isDeepStrictEqual(left, right));
    expect(deepEqual(right, left)).toBe(isDeepStrictEqual(right, left));
  });

  it('treats dates with different times as different', () => {
    const earlier = new Date('2026-12-01T08:00:00.000Z');
    const later = new Date('2026-12-02T08:00:00.000Z');

    expect(deepEqual(earlier, later)).toBe(false);
  });

  it('treats the same object reference as equal', () => {
    const shared = new Date('2026-12-01T08:00:00.000Z');

    expect(deepEqual(shared, shared)).toBe(true);
  });

  it('compares objects without a prototype structurally', () => {
    const left = Object.assign(Object.create(null) as Record<string, unknown>, { a: 1 });
    const right = Object.assign(Object.create(null) as Record<string, unknown>, { a: 1 });

    expect(deepEqual(left, right)).toBe(true);
  });

  it('compares class instances by identity', () => {
    class Box {
      constructor(readonly value: number) {}
    }

    expect(deepEqual(new Box(1), new Box(1))).toBe(false);
  });
});
