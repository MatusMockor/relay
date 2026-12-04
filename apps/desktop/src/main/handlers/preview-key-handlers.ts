import { type EventHub, streamHub } from '@relay/local-runtime';
import type { PreviewKeyEvent } from '@relay/shared/ipc';
import type { IpcStreamHandlers } from '@relay/local-runtime/ipc';

const MAX_BUFFERED_KEYS = 4;

export const createPreviewKeyStreamHandlers = (
  keys: EventHub<PreviewKeyEvent>,
): IpcStreamHandlers => ({
  'app.window.previewKey': (_input, signal) => streamHub(keys, signal, MAX_BUFFERED_KEYS),
});
