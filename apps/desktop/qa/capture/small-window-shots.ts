import { resizeWindow, SMALLEST } from '../app/window-size';
import { readQaEnv } from '../config/qa-env';
import type { AppSession } from '../scenarios/app-session';
import { takeThemed } from './themed-shots';

export const takeInEverySize = async (
  session: Pick<AppSession, 'app' | 'page' | 'shots'>,
  name: string,
): Promise<void> => {
  const { app, page } = session;
  const { QA_WINDOW_WIDTH: width, QA_WINDOW_HEIGHT: height } = readQaEnv();
  await takeThemed(session, name);
  await resizeWindow(app.electron, page, SMALLEST);
  await takeThemed(session, `${name} ${String(SMALLEST.width)}`);
  await resizeWindow(app.electron, page, { width, height });
};
