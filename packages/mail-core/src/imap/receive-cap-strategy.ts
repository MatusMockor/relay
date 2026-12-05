import type { ImapFlow } from 'imapflow';
import type { ImapResponseLimits } from './imap-client-factory';
import { type ReceiveCapHandle, withReceiveCap } from './receive-cap';

export interface ReceiveCap {
  run<T>(client: ImapFlow, bytes: number, work: (cap: ReceiveCapHandle) => Promise<T>): Promise<T>;
}

const UNNARROWED: ReceiveCapHandle = { narrow: () => undefined };

export const UNCAPPED_RECEIVE: ReceiveCap = {
  run: (_client, _bytes, work) => work(UNNARROWED),
};

export const STREAMER_RECEIVE_CAP: ReceiveCap = { run: withReceiveCap };

export const receiveCapOf = (limits: ImapResponseLimits | undefined): ReceiveCap =>
  limits === undefined ? UNCAPPED_RECEIVE : STREAMER_RECEIVE_CAP;
