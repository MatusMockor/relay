import {
  INITIAL_MAIL_HEIGHT_STATE,
  MAX_RESIZE_CHANGES,
  MAX_REVERSALS,
  type MailHeightReport,
  type MailHeightState,
  restartMailHeight,
  settleMailHeight,
} from '../mail-height-settler';

const content = (value: number): MailHeightReport => ({ value, cause: 'content' });
const resize = (value: number): MailHeightReport => ({ value, cause: 'resize' });

const settleAll = (reports: readonly MailHeightReport[]): MailHeightState =>
  reports.reduce(settleMailHeight, INITIAL_MAIL_HEIGHT_STATE);

describe('mail height settler', () => {
  it('grows fully for equal images loading in a row', () => {
    expect(settleAll([content(400), content(520), content(640)]).height).toBe(640);
  });

  it('shrinks when the content gets shorter', () => {
    expect(settleAll([content(640), content(500)]).height).toBe(500);
  });

  it('refuses growth that only follows a viewport resize', () => {
    const doubling = [content(160), resize(320), resize(640), resize(1280)];

    expect(settleAll(doubling).height).toBe(160);
  });

  it('stops a flip-flop between two heights that depend on the viewport', () => {
    const flipFlop = Array.from({ length: 10 }, (_, index) =>
      index % 2 === 0 ? resize(80) : resize(952),
    );

    const settled = settleAll([content(952), ...flipFlop]);

    expect(settled.height).toBe(80);
    expect(settled.resizeChanges).toBeLessThanOrEqual(MAX_RESIZE_CHANGES);
  });

  it('ignores resize reports after three resize-only changes', () => {
    const settled = settleAll([content(300), resize(500), resize(250), resize(600), resize(120)]);

    expect(settled.height).toBe(250);
    expect(settled.resizeChanges).toBe(MAX_RESIZE_CHANGES);
  });

  it('grows from content after the resize freeze, so late images are not clipped', () => {
    const settled = settleAll([content(300), resize(500), resize(250), resize(600), content(900)]);

    expect(settled.resizeChanges).toBe(MAX_RESIZE_CHANGES);
    expect(settled.height).toBe(900);
    expect(settleMailHeight(settled, content(1200)).height).toBe(1200);
  });

  it('keeps the reversal freeze at the taller height after the resize freeze', () => {
    const resizeFrozen = settleAll([content(300), resize(500), resize(250), resize(600)]);
    const alternating = Array.from({ length: 8 }, (_, index) =>
      index % 2 === 0 ? content(952) : content(500),
    );

    const settled = alternating.reduce(settleMailHeight, resizeFrozen);

    expect(settled.reversals).toBe(MAX_REVERSALS);
    expect(settled.height).toBe(952);
    expect(settleMailHeight(settled, content(1400))).toBe(settled);
    expect(settleMailHeight(settled, resize(200))).toBe(settled);
  });

  it('ignores a resize report that keeps the height', () => {
    expect(settleAll([content(300), resize(300)])).toMatchObject({
      height: 300,
      resizeChanges: 0,
    });
  });

  it('stops content reports that keep reversing at the taller height', () => {
    const alternating = Array.from({ length: 12 }, (_, index) =>
      index % 2 === 0 ? content(952) : content(500),
    );

    const settled = settleAll(alternating);

    expect(settled.reversals).toBe(MAX_REVERSALS);
    expect(settled.height).toBe(952);
    expect(settleMailHeight(settled, content(500))).toBe(settled);
  });

  it('counts a reversal between a content growth and a resize shrink', () => {
    const settled = settleAll([content(600), resize(400), content(700), resize(300)]);

    expect(settled.reversals).toBe(MAX_REVERSALS);
    expect(settled.height).toBe(700);
  });

  it('keeps growing and shrinking in one direction without reversals', () => {
    const settled = settleAll([content(300), content(600), content(900), content(1200)]);

    expect(settled.reversals).toBe(0);
    const shrinking = [content(900), content(700), content(500)];

    expect(shrinking.reduce(settleMailHeight, restartMailHeight(1000)).reversals).toBe(0);
  });

  it('starts over for a new page and keeps the height', () => {
    const frozen = settleAll([content(900), content(500), content(900), content(500)]);

    const restarted = restartMailHeight(frozen.height);

    expect(restarted).toStrictEqual({ ...INITIAL_MAIL_HEIGHT_STATE, height: frozen.height });
    expect(settleMailHeight(restarted, content(640)).height).toBe(640);
  });
});
