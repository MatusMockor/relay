import type { FetchMessageObject, FetchQueryObject } from 'imapflow';

const PAYLOAD_ITEMS = [
  'source',
  'headers',
  'bodyStructure',
  'envelope',
  'size',
  'internalDate',
] as const;

const requested = (value: unknown): boolean => value !== undefined && value !== false;

const carriesSection = (message: FetchMessageObject): boolean =>
  (message.bodyParts?.size ?? 0) > 0 || message.headers !== undefined;

export const answersQuery = (query: FetchQueryObject, message: FetchMessageObject): boolean => {
  if (PAYLOAD_ITEMS.some((item) => requested(query[item]) && message[item] !== undefined)) {
    return true;
  }
  return (query.bodyParts?.length ?? 0) > 0 && carriesSection(message);
};
