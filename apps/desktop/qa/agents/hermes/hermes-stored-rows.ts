import type { HermesConversation } from './hermes-conversation';
import type { DeskReply } from '../paperclip/desk-reply';
import type { HermesDeskState } from './hermes-desk-state';

const MESSAGES = /^\/api\/sessions\/([^/]+)\/messages$/;

const storedRow = (row: HermesConversation['rows'][number]) => ({
  role: row.role,
  tool_name: row.name ?? null,
  tool_call_id: row.tool_call_id ?? null,
  timestamp: row.timestamp,
  display_kind: row.display_kind ?? null,
  display_metadata: row.display_metadata ?? null,
  effect_disposition: null,
  content: row.result ?? row.text ?? '',
});

export const isStoredRead = (method: string | undefined, url: string): boolean =>
  method === 'GET' && MESSAGES.test(new URL(url, 'http://hermes.test').pathname);

export const storedRows = ({ conversations }: HermesDeskState, target: string): DeskReply => {
  const { pathname, searchParams: params } = new URL(target, 'http://hermes.test');
  const id = decodeURIComponent(MESSAGES.exec(pathname)?.[1] ?? '');
  const conversation = conversations.find((item) => item.id === id);
  if (conversation?.profile !== params.get('profile')) {
    return { status: 404, body: { detail: 'Session not found' } };
  }
  const end = Number(params.get('before_cursor') ?? conversation.rows.length);
  const start = Math.max(0, end - Number(params.get('limit') ?? 200));
  return {
    status: 200,
    body: {
      session_id: id,
      messages: conversation.rows.slice(start, end).map(storedRow),
      pagination: { has_more: start > 0, next_cursor: start > 0 ? String(start) : null },
    },
  };
};
