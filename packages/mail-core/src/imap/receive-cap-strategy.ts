import type { FetchMessageObject, ImapFlow } from 'imapflow';
import { SOURCE_SLACK_BYTES } from './budgeted-fetch';
import type { ImapResponseLimits } from './imap-client-factory';
import { type ReceiveCapHandle, withReceiveCap } from './receive-cap';
import { fetchSingle, MAX_SINGLE_ROWS, type SingleFetch } from './single-fetch';
import { MOBILE_STRAY_ALLOWANCE } from './stray-meter';

export interface ReceiveCap {
  readonly bounded: boolean;
  run<T>(client: ImapFlow, bytes: number, work: (cap: ReceiveCapHandle) => Promise<T>): Promise<T>;
  single(client: ImapFlow, request: SingleFetch, bytes: number): Promise<FetchMessageObject | null>;
}

const UNNARROWED: ReceiveCapHandle = { narrow: () => undefined };

const UNLIMITED = { bytes: Number.POSITIVE_INFINITY, rows: Number.POSITIVE_INFINITY };
const UNBOUNDED = { matched: UNLIMITED, stray: UNLIMITED };

export const UNCAPPED_RECEIVE: ReceiveCap = {
  bounded: false,
  run: (_client, _bytes, work) => work(UNNARROWED),
  single: (client, request) => fetchSingle(client, request, UNBOUNDED, UNNARROWED),
};

export const STREAMER_RECEIVE_CAP: ReceiveCap = {
  bounded: true,
  run: withReceiveCap,
  single: (client, request, bytes) =>
    withReceiveCap(client, bytes, (cap) =>
      fetchSingle(
        client,
        request,
        {
          matched: { bytes: bytes + SOURCE_SLACK_BYTES, rows: MAX_SINGLE_ROWS },
          stray: MOBILE_STRAY_ALLOWANCE,
        },
        cap,
      ),
    ),
};

export const receiveCapOf = (limits: ImapResponseLimits | undefined): ReceiveCap =>
  limits === undefined ? UNCAPPED_RECEIVE : STREAMER_RECEIVE_CAP;
