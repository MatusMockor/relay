import { describe, expect, it } from 'vitest';
import { goesBack, moveEdge, startEdge } from '../src/thread/edge-gesture';

type Step = readonly [dx: number, dy: number];

const drag = (...steps: readonly Step[]) =>
  steps.reduce((state, [dx, dy]) => moveEdge(state, dx, dy), startEdge(12));

describe('edge gesture', () => {
  it.each([
    [0, 'pending'],
    [23, 'pending'],
    [24, 'idle'],
    [200, 'idle'],
  ] as const)('starts only in the first 24 px: %s is %s', (x, phase) => {
    expect(startEdge(x).phase).toBe(phase);
  });

  it('goes back from exactly 96 px to the right', () => {
    expect(goesBack(drag([40, 0], [96, 0]))).toBe(true);
    expect(goesBack(drag([40, 0], [95, 0]))).toBe(false);
    expect(goesBack(drag([96, 0]))).toBe(true);
  });

  it('uses the final position, not the furthest one', () => {
    expect(goesBack(drag([40, 0], [200, 0], [95, 0]))).toBe(false);
    expect(drag([40, 0], [200, 0], [95, 0])).toEqual({ phase: 'swiping', dx: 95 });
  });

  it('never follows to the left', () => {
    expect(drag([-40, 0])).toMatchObject({ dx: 0 });
    expect(goesBack(drag([-40, 0], [120, 0]))).toBe(false);
    expect(drag([40, 0], [-30, 0])).toEqual({ phase: 'swiping', dx: 0 });
  });

  it('gives a vertical drag up for good', () => {
    expect(goesBack(drag([4, 30], [200, 30]))).toBe(false);
    expect(goesBack(drag([60, 60], [200, 60]))).toBe(false);
  });

  it('stops when a horizontal drag turns vertical', () => {
    const turned = drag([40, 0], [120, 100]);
    expect(turned).toMatchObject({ dx: 0 });
    expect(goesBack(moveEdge(turned, 300, 100))).toBe(false);
  });

  it('accepts a slightly slanted drag', () => {
    expect(goesBack(drag([12, 7], [60, 30], [120, 60]))).toBe(true);
  });

  it('ignores a drag that started elsewhere', () => {
    expect(goesBack(moveEdge(startEdge(24), 200, 0))).toBe(false);
  });
});
