import type { Page } from 'playwright';

export interface Point {
  readonly x: number;
  readonly y: number;
}

const DRAG_STEPS = 12;

const between = (from: Point, to: Point, step: number): Point => ({
  x: from.x + ((to.x - from.x) * step) / DRAG_STEPS,
  y: from.y + ((to.y - from.y) * step) / DRAG_STEPS,
});

export const dragHeld = async (
  page: Page,
  from: Point,
  to: Point,
): Promise<() => Promise<void>> => {
  const session = await page.context().newCDPSession(page);
  const send = (type: 'mouseMoved' | 'mousePressed' | 'mouseReleased', at: Point, held = true) =>
    session.send('Input.dispatchMouseEvent', {
      type,
      ...at,
      button: held ? 'left' : 'none',
      buttons: held && type !== 'mouseReleased' ? 1 : 0,
      clickCount: type === 'mouseMoved' ? 0 : 1,
    });
  await send('mouseMoved', from, false);
  await send('mousePressed', from);
  for (let step = 1; step <= DRAG_STEPS; step += 1) {
    await send('mouseMoved', between(from, to, step));
  }
  return async () => {
    await send('mouseReleased', to);
    await session.detach();
  };
};
