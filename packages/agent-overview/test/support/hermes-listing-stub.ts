import { refuse, type StubAnswer } from './hermes-gateway-stub';
import type { StubPayload } from './hermes-conversation-stub';

const activityOf = ({ last_active_at, started_at }: StubPayload): number =>
  Number(last_active_at ?? started_at);

const isFound = ({ id, title }: StubPayload, query: string): boolean =>
  [id, title].some((text) => String(text).toLowerCase().includes(query.toLowerCase()));

export const listed = (
  rows: readonly StubPayload[],
  { scope, query, limit }: StubPayload,
): StubAnswer => {
  const size = Number(limit ?? 200);
  if (scope === 'live') {
    return query === undefined
      ? { result: { sessions: rows.slice(0, size), scope } }
      : refuse('invalid_params');
  }
  const found = rows
    .filter((row) => typeof query !== 'string' || isFound(row, query))
    .sort((left, right) => activityOf(right) - activityOf(left));
  const sessions = found.slice(0, size);
  const last = String(sessions.at(-1)?.id);
  return {
    result: { sessions, scope, next_cursor: found.length > size ? `after:${last}` : null },
  };
};
