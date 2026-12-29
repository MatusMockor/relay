import { resizeWindow } from '../app/window-size';
import { readQaEnv } from '../config/qa-env';
import type { AppSession } from '../scenarios/app-session';
import { takeThemed } from './themed-shots';

export const SMALLEST = { width: 960, height: 600 } as const;

export const takeInEverySize = async (
  session: Pick<AppSession, 'app' | 'page' | 'shots'>,
  name: string,
): Promise<void> => {
  const { app, page } = session;
  const { QA_WINDOW_WIDTH: width, QA_WINDOW_HEIGHT: height } = readQaEnv();
  await takeThemed(session, name);
  await resizeWindow(app.electron, page, SMALLEST);
  await takeThemed(session, `${name} 960`);
  await resizeWindow(app.electron, page, { width, height });
};
