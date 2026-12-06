import type { FetchMessageObject, FetchQueryObject } from 'imapflow';

const PAYLOAD_ITEMS = [
  'source',
  'headers',
  'bodyStructure',
  'envelope',
  'size',
  'internalDate',
] as const;

const TOP_HEADER_SECTION = 'header';

export type RowCheck = (message: FetchMessageObject) => boolean;

export const ANY_ROW: RowCheck = () => true;

const requested = (value: unknown): boolean => value !== undefined && value !== false;

const sectionKeys = (query: FetchQueryObject): string[] =>
  (query.bodyParts ?? []).map((part) => (typeof part === 'string' ? part : part.key).toLowerCase());

const carriesSection = (message: FetchMessageObject, key: string): boolean =>
  key === TOP_HEADER_SECTION ? message.headers !== undefined : message.bodyParts?.has(key) === true;

export const answersQuery = (query: FetchQueryObject, message: FetchMessageObject): boolean => {
  const items = PAYLOAD_ITEMS.filter((item) => requested(query[item]));
  const keys = sectionKeys(query);
  if (items.length === 0 && keys.length === 0) {
    return false;
  }
  return (
    items.every((item) => message[item] !== undefined) &&
    keys.every((key) => carriesSection(message, key))
  );
};
