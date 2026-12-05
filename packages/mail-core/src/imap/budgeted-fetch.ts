import { ProviderError } from '@relay/engine';
import type { FetchMessageObject, FetchQueryObject, ImapFlow } from 'imapflow';
import { ReceiveCapExceededError, type ReceiveCapHandle, withReceiveCap } from './receive-cap';

export const SUMMARY_BYTES_PER_MESSAGE = 262_144;
export const SOURCE_SLACK_BYTES = 65_536;

export class FetchBudgetExceededError extends ProviderError {
  constructor(
    readonly budgetBytes: number,
    options?: ErrorOptions,
  ) {
    super(`IMAP fetch returned more than its budget of ${budgetBytes} bytes`, options);
  }
}

export type MessageSize = (message: FetchMessageObject) => number;

const partBytes = (parts: Map<string, Buffer> | undefined): number =>
  [...(parts?.values() ?? [])].reduce((total, part) => total + part.length, 0);

export const fetchedBytes: MessageSize = (message) =>
  (message.source?.length ?? 0) + (message.headers?.length ?? 0) + partBytes(message.bodyParts);

const collect = async (
  client: ImapFlow,
  request: { readonly range: string; readonly query: FetchQueryObject },
  budgetBytes: number,
  sizeOf: MessageSize,
  cap: ReceiveCapHandle,
): Promise<FetchMessageObject[]> => {
  const messages: FetchMessageObject[] = [];
  let collected = 0;
  for await (const message of client.fetch(request.range, request.query, { uid: true })) {
    collected += sizeOf(message);
    if (collected > budgetBytes) {
      client.close();
      throw new FetchBudgetExceededError(budgetBytes);
    }
    messages.push(message);
    cap.narrow(budgetBytes - collected);
  }
  return messages;
};

export const budgetedFetch = (
  client: ImapFlow,
  range: string,
  query: FetchQueryObject,
  budgetBytes: number,
  sizeOf: MessageSize,
): Promise<FetchMessageObject[]> =>
  withReceiveCap(client, budgetBytes, (cap) =>
    collect(client, { range, query }, budgetBytes, sizeOf, cap),
  ).catch((error: unknown) => {
    if (error instanceof ReceiveCapExceededError) {
      throw new FetchBudgetExceededError(budgetBytes, { cause: error });
    }
    throw error;
  });
