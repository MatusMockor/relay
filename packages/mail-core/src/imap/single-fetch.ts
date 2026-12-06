import type { FetchMessageObject, FetchQueryObject, ImapFlow } from 'imapflow';
import { answersQuery } from './fetch-answer';
import { type FetchBudget, FetchMeter } from './fetch-meter';
import type { ReceiveCapHandle } from './receive-cap';
import { type StrayAllowance, StrayMeter } from './stray-meter';

export const MAX_SINGLE_ROWS = 8;

export interface SingleFetch {
  readonly uid: number;
  readonly query: FetchQueryObject;
}

export interface SingleLimits {
  readonly matched: FetchBudget;
  readonly stray: StrayAllowance;
}

export const fetchSingle = async (
  client: ImapFlow,
  request: SingleFetch,
  limits: SingleLimits,
  cap: ReceiveCapHandle,
): Promise<FetchMessageObject | null> => {
  const meter = new FetchMeter(client, limits.matched, cap);
  const strays = new StrayMeter(client, limits.stray);
  let kept: FetchMessageObject | null = null;
  let unanswered: FetchMessageObject | null = null;
  for await (const message of client.fetch(String(request.uid), request.query, { uid: true })) {
    if (message.uid !== request.uid) {
      strays.charge(message);
      continue;
    }
    if (!answersQuery(request.query, message)) {
      strays.charge(message);
      unanswered ??= message;
      continue;
    }
    meter.charge(message);
    kept ??= message;
  }
  return kept ?? unanswered;
};
