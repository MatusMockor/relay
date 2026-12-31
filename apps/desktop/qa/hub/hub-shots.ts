import assert from 'node:assert/strict';
import { resizeWindow } from '../app/window-size';
import { takeThemed } from '../capture/themed-shots';
import { readQaEnv } from '../config/qa-env';
import type { HubContext } from './hub-context';

export const NARROW = { width: 728, height: 900 } as const;

const TOLERANCE_PX = 1;

const assertNoSideScroll = async ({ page }: HubContext, name: string): Promise<void> => {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  assert.ok(overflow <= TOLERANCE_PX, `${name} is ${String(overflow)} px wider than the window`);
};

export const takeEverywhere = async (context: HubContext, name: string): Promise<void> => {
  const { app, page } = context;
  const { QA_WINDOW_WIDTH: width, QA_WINDOW_HEIGHT: height } = readQaEnv();
  await takeThemed(context, name);
  await assertNoSideScroll(context, name);
  await resizeWindow(app.electron, page, NARROW);
  try {
    await takeThemed(context, `${name} ${String(NARROW.width)}`);
    await assertNoSideScroll(context, `${name} ${String(NARROW.width)}`);
  } finally {
    await resizeWindow(app.electron, page, { width, height });
  }
};
