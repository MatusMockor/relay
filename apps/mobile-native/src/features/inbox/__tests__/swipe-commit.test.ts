import { swipeCommit } from '../swipe-commit';

const NARROW = 300;
const WIDE = 500;

const end = (
  patch: Partial<Parameters<typeof swipeCommit>[0]>,
): Parameters<typeof swipeCommit>[0] => ({
  startX: 120,
  translationX: 0,
  translationY: 0,
  width: NARROW,
  canceled: false,
  ...patch,
});

describe('swipeCommit', () => {
  it('commits right past the threshold', () => {
    expect(swipeCommit(end({ translationX: 100 }))).toBe('done');
  });

  it('commits left past the threshold', () => {
    expect(swipeCommit(end({ translationX: -100 }))).toBe('remind');
  });

  it('ignores a start inside the edge', () => {
    expect(swipeCommit(end({ startX: 12, translationX: 200 }))).toBeNull();
    expect(swipeCommit(end({ startX: 23, translationX: 200 }))).toBeNull();
    expect(swipeCommit(end({ startX: 24, translationX: 200 }))).toBe('done');
    expect(swipeCommit(end({ startX: 25, translationX: 200 }))).toBe('done');
  });

  it('ignores a diagonal movement', () => {
    expect(swipeCommit(end({ translationX: 150, translationY: 120 }))).toBeNull();
  });

  it('ignores a short swipe', () => {
    expect(swipeCommit(end({ translationX: 90 }))).toBeNull();
    expect(swipeCommit(end({ translationX: -90 }))).toBeNull();
  });

  it('uses 30 % of a wide row', () => {
    expect(swipeCommit(end({ width: WIDE, translationX: 140 }))).toBeNull();
    expect(swipeCommit(end({ width: WIDE, translationX: 150 }))).toBe('done');
    expect(swipeCommit(end({ width: WIDE, translationX: -150 }))).toBe('remind');
  });

  it('ignores a cancelled gesture past the threshold', () => {
    expect(swipeCommit(end({ translationX: 200, canceled: true }))).toBeNull();
  });
});
