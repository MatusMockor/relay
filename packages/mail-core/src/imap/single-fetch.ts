import type { FetchMessageObject, FetchQueryObject, ImapFlow } from 'imapflow';
import { type FetchBudget, FetchMeter } from './fetch-meter';
import type { ReceiveCapHandle } from './receive-cap';

export const MAX_SINGLE_ROWS = 8;

export interface SingleFetch {
  readonly uid: number;
  readonly query: FetchQueryObject;
}

export const fetchSingle = async (
  client: ImapFlow,
  request: SingleFetch,
  budget: FetchBudget,
  cap: ReceiveCapHandle,
): Promise<FetchMessageObject | null> => {
  const meter = new FetchMeter(client, budget, cap);
  let kept: FetchMessageObject | null = null;
  for await (const message of client.fetch(String(request.uid), request.query, { uid: true })) {
    meter.charge(message);
    if (kept === null && message.uid === request.uid) {
      kept = message;
    }
  }
  return kept;
};
