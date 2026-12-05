import { createMailHeightSettler } from '../mail-height-settler';

const WIDTH = 390;

describe('mail height settler', () => {
  it('follows the content up and down', () => {
    const settle = createMailHeightSettler();

    expect(settle(WIDTH, 500)).toBe(500);
    expect(settle(WIDTH, 300)).toBe(300);
    expect(settle(WIDTH, 720)).toBe(720);
  });

  it('stops growing when two reports in a row add the same delta', () => {
    const settle = createMailHeightSettler();

    expect([400, 432, 464, 496, 900].map((height) => settle(WIDTH, height))).toEqual([
      400, 432, 432, 432, 432,
    ]);
    expect(settle(WIDTH, 200)).toBe(200);
    expect(settle(WIDTH, 260)).toBe(200);
  });

  it('keeps growing while the deltas differ', () => {
    const settle = createMailHeightSettler();

    expect([300, 420, 460, 700].map((height) => settle(WIDTH, height))).toEqual([
      300, 420, 460, 700,
    ]);
  });

  it('starts over at a new width', () => {
    const settle = createMailHeightSettler();
    [400, 432, 464].forEach((height) => settle(WIDTH, height));

    expect(settle(320, 600)).toBe(600);
    expect(settle(320, 650)).toBe(650);
  });
});
