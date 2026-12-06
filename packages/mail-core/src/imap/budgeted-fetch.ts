import type { FetchMessageObject, FetchQueryObject, ImapFlow } from 'imapflow';
import { answersQuery } from './fetch-answer';
import { FetchBudgetExceededError, FetchMeter } from './fetch-meter';
import { ReceiveCapExceededError, type ReceiveCapHandle, withReceiveCap } from './receive-cap';
import { uidSet } from './uid-batches';

export { FetchBudgetExceededError, fetchedBytes, RESPONSE_FLOOR_BYTES } from './fetch-meter';

export const SUMMARY_BYTES_PER_MESSAGE = 262_144;
export const SOURCE_SLACK_BYTES = 65_536;

const collect = async (
  client: ImapFlow,
  request: { readonly uids: readonly number[]; readonly query: FetchQueryObject },
  budgetBytes: number,
  cap: ReceiveCapHandle,
): Promise<FetchMessageObject[]> => {
  const meter = new FetchMeter(client, { bytes: budgetBytes, rows: Number.POSITIVE_INFINITY }, cap);
  const pending = new Set(request.uids);
  const messages: FetchMessageObject[] = [];
  for await (const message of client.fetch(uidSet(request.uids), request.query, { uid: true })) {
    meter.charge(message);
    if (answersQuery(request.query, message) && pending.delete(message.uid)) {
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
): Promise<FetchMessageObject[]> =>
  withReceiveCap(client, budgetBytes, (cap) =>
    collect(client, { uids, query }, budgetBytes, cap),
  ).catch((error: unknown) => {
    if (error instanceof ReceiveCapExceededError) {
      throw new FetchBudgetExceededError(budgetBytes, { cause: error });
    }
    throw error;
  });
