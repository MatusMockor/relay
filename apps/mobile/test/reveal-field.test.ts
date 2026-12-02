import { describe, expect, it } from 'vitest';
import { scrollShift } from '../src/compose/reveal-field';

const VIEW = { top: 100, bottom: 300 };

describe('scroll shift', () => {
  it.each([
    ['stays when the target is visible', { top: 100, bottom: 300 }, 0],
    ['moves up to a target above', { top: 40, bottom: 120 }, -60],
    ['moves down to a target below', { top: 250, bottom: 350 }, 50],
    ['moves down to a hidden target', { top: 500, bottom: 600 }, 300],
    ['shows the start of a target that does not fit, from above', { top: 20, bottom: 400 }, -80],
    ['shows the start of a target that does not fit, from below', { top: 150, bottom: 900 }, 50],
  ])('%s', (_name, target, shift) => {
    expect(scrollShift(VIEW, target)).toBe(shift);
  });
});
