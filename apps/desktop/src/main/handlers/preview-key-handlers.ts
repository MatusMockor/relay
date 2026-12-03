import type { EventHub } from '@relay/local-runtime';
import type { PreviewKeyEvent } from '@relay/shared/ipc';
import { streamHub } from '../events/hub-stream';
import type { IpcStreamHandlers } from '../ipc/stream-router';

const MAX_BUFFERED_KEYS = 4;

export const createPreviewKeyStreamHandlers = (
  keys: EventHub<PreviewKeyEvent>,
): IpcStreamHandlers => ({
  'app.window.previewKey': (_input, signal) => streamHub(keys, signal, MAX_BUFFERED_KEYS),
});
