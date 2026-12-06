import type { FetchMessageObject, FetchQueryObject, ImapFlow } from 'imapflow';
import { ANY_ROW, answersQuery, type RowCheck } from './fetch-answer';
import { FetchBudgetExceededError, FetchMeter } from './fetch-meter';
import { ReceiveCapExceededError, type ReceiveCapHandle, withReceiveCap } from './receive-cap';
import { uidSet } from './uid-batches';

export { FetchBudgetExceededError, fetchedBytes, RESPONSE_FLOOR_BYTES } from './fetch-meter';

export const SUMMARY_BYTES_PER_MESSAGE = 262_144;
export const SOURCE_SLACK_BYTES = 65_536;

interface BatchRequest {
  readonly uids: readonly number[];
  readonly query: FetchQueryObject;
  readonly accepts: RowCheck;
}

const usable = (request: BatchRequest, message: FetchMessageObject): boolean =>
  answersQuery(request.query, message) && request.accepts(message);

const collect = async (
  client: ImapFlow,
  request: BatchRequest,
  budgetBytes: number,
  cap: ReceiveCapHandle,
): Promise<FetchMessageObject[]> => {
  const meter = new FetchMeter(client, { bytes: budgetBytes, rows: Number.POSITIVE_INFINITY }, cap);
  const pending = new Set(request.uids);
  const messages: FetchMessageObject[] = [];
  for await (const message of client.fetch(uidSet(request.uids), request.query, { uid: true })) {
    meter.charge(message);
    if (usable(request, message) && pending.delete(message.uid)) {
      messages.push(message);
    }
  }
  return messages;
};

export const budgetedFetch = (
  client: ImapFlow,
  uids: readonly number[],
  query: FetchQueryObject,
  budgetBytes: number,
  accepts: RowCheck = ANY_ROW,
): Promise<FetchMessageObject[]> =>
  withReceiveCap(client, budgetBytes, (cap) =>
    collect(client, { uids, query, accepts }, budgetBytes, cap),
  ).catch((error: unknown) => {
    if (error instanceof ReceiveCapExceededError) {
      throw new FetchBudgetExceededError(budgetBytes, { cause: error });
    }
    throw error;
  });
