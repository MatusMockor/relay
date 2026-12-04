import { streamHub } from '@relay/local-runtime';
import type { IpcStreamHandlers } from '@relay/local-runtime/ipc';
import type { FullScreenState } from '../window/full-screen-state';

const MAX_BUFFERED_STATUSES = 10;

export const createWindowStreamHandlers = (fullScreen: FullScreenState): IpcStreamHandlers => ({
  'app.window.fullScreen': (_input, signal) =>
    streamHub(fullScreen.changes, signal, MAX_BUFFERED_STATUSES, () => [fullScreen.status()]),
});
