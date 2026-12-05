import {
  INITIAL_MAIL_HEIGHT_STATE,
  MAX_RESIZE_CHANGES,
  type MailHeightReport,
  type MailHeightState,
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

  it('freezes after three resize-only changes, content included', () => {
    const settled = settleAll([content(300), resize(500), resize(250), resize(600), content(900)]);

    expect(settled).toStrictEqual({ height: 250, resizeChanges: MAX_RESIZE_CHANGES });
  });

  it('ignores a resize report that keeps the height', () => {
    expect(settleAll([content(300), resize(300)])).toStrictEqual({
      height: 300,
      resizeChanges: 0,
    });
  });
});
