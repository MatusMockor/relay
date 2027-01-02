import type { HermesConversationStub } from './hermes-conversation-stub';

const MESSAGES = /^\/api\/sessions\/([^/]+)\/messages$/;
const PARAMS = new Set([
  'profile',
  'limit',
  'order',
  'include_compacted',
  'inline_images',
  'tool_preview_chars',
  'before_cursor',
]);

interface StubReply {
  readonly status: number;
  readonly body: unknown;
}

export const storedResults = (
  conversations: readonly HermesConversationStub[],
  target: string,
): StubReply => {
  const { pathname, searchParams: params } = new URL(target, 'http://hermes.test');
  const id = decodeURIComponent(MESSAGES.exec(pathname)?.[1] ?? '');
  const conversation = conversations.find(({ input }) => input.id === id);
  if (conversation?.input.profile !== params.get('profile')) {
    return { status: 404, body: { detail: 'Session not found' } };
  }
  if ([...params.keys()].some((name) => !PARAMS.has(name))) {
    return { status: 400, body: { detail: 'unknown parameter' } };
  }
  const end = Number(params.get('before_cursor') ?? conversation.rows.length);
  const start = Math.max(0, end - Number(params.get('limit')));
  const messages = conversation.rows.slice(start, end).map((row) => ({
    role: row.role,
    tool_name: row.name ?? null,
    tool_call_id: row.tool_call_id ?? null,
    timestamp: row.timestamp,
    effect_disposition: conversation.skipped.has(String(row.tool_call_id)) ? 'none' : null,
    display_kind: row.display_kind ?? null,
    display_metadata: row.display_metadata ?? null,
    content: conversation.results.get(String(row.tool_call_id)) ?? row.text ?? '',
  }));
  const pagination = { has_more: start > 0, next_cursor: start > 0 ? String(start) : null };
  return { status: 200, body: { session_id: id, messages, pagination } };
};
