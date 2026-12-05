import type { ImapFlow } from 'imapflow';
import { type Fields, isFields } from './object-fields';
import {
  capFailureOf,
  type ReceiveCapExceededError,
  ReceiveCapUnavailableError,
} from './receive-cap-errors';

export {
  ReceiveCapExceededError,
  ReceiveCapUnavailableError,
  whenCapExceeded,
} from './receive-cap-errors';

export const RECEIVE_FRAMING_BYTES = 65_536;

export interface StreamerLimits {
  maxLiteralSize: number;
  maxResponseSize: number;
}

export interface ReceiveCapHandle {
  narrow(bytes: number): void;
}

const hasLimits = (value: Fields): value is Fields & StreamerLimits =>
  typeof value['maxLiteralSize'] === 'number' && typeof value['maxResponseSize'] === 'number';

const streamerOf = (client: unknown): StreamerLimits | null => {
  if (!isFields(client)) {
    return null;
  }
  const streamer = client['streamer'];
  if (!isFields(streamer) || !hasLimits(streamer)) {
    return null;
  }
  return streamer;
};

const snapshot = (limits: StreamerLimits): StreamerLimits => ({
  maxLiteralSize: limits.maxLiteralSize,
  maxResponseSize: limits.maxResponseSize,
});

export const streamerLimitsOf = (client: unknown): StreamerLimits | null => {
  const streamer = streamerOf(client);
  return streamer === null ? null : snapshot(streamer);
};

const lower = (streamer: StreamerLimits, bytes: number): void => {
  const literal = Math.min(Math.max(Math.floor(bytes), 0), streamer.maxLiteralSize);
  streamer.maxLiteralSize = literal;
  streamer.maxResponseSize = Math.min(literal + RECEIVE_FRAMING_BYTES, streamer.maxResponseSize);
};

export const withReceiveCap = async <T>(
  client: ImapFlow,
  bytes: number,
  work: (cap: ReceiveCapHandle) => Promise<T>,
): Promise<T> => {
  const streamer = streamerOf(client);
  if (streamer === null) {
    throw new ReceiveCapUnavailableError();
  }
  const saved = snapshot(streamer);
  const seen: { failure: ReceiveCapExceededError | null } = { failure: null };
  const onError = (error: Error): void => {
    seen.failure ??= capFailureOf(error);
  };
  const cap: ReceiveCapHandle = {
    narrow: (next) => {
      lower(streamer, next);
    },
  };
  cap.narrow(bytes);
  client.on('error', onError);
  try {
    return await work(cap);
  } catch (error) {
    throw seen.failure ?? error;
  } finally {
    client.off('error', onError);
    streamer.maxLiteralSize = saved.maxLiteralSize;
    streamer.maxResponseSize = saved.maxResponseSize;
  }
};
