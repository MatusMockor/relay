import { type EventHub, streamHub } from '@relay/local-runtime';
import type { TrackpadScrollEvent } from '@relay/shared/ipc';
import type { IpcStreamHandlers } from '@relay/local-runtime/ipc';

const MAX_BUFFERED_PHASES = 8;

export const createTrackpadStreamHandlers = (
  scrolls: EventHub<TrackpadScrollEvent>,
): IpcStreamHandlers => ({
  'app.window.trackpadScroll': (_input, signal) => streamHub(scrolls, signal, MAX_BUFFERED_PHASES),
});
