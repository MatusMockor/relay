import type { HermesAgentConfig, HermesWorkRef } from '@relay/shared/domain';
import { z } from 'zod';
import { AgentSourceError } from '../../core/agent-source-error';
import { encodeSegment } from '../../core/url-segment';
import { AllowlistTransport } from '../../http/allowlist-transport';
import type { HttpReply, HttpTransport } from '../../http/http-transport';
import { parseJson, parseReply } from '../../http/parse-reply';
import { escapePath, type HermesAuthClient } from '../hermes-auth-client';
import type { HermesSession } from '../hermes-session';
import { hermesUrl } from '../hermes-url';
import { isTurnRow, TAIL_LIMITS, type TurnRow } from '../turn-ending';
import { HermesRowMetadataSchema } from './hermes-work-schemas';

const PAGE = {
  limit: '200',
  order: 'latest',
  include_compacted: 'true',
  inline_images: 'false',
  tool_preview_chars: '8192',
};
const TAIL = { ...PAGE, tool_preview_chars: '1' };
const PARAMS = [...Object.keys(PAGE), 'profile', 'before_cursor'];

const StoredMessageSchema = z.object({
  role: z.string(),
  tool_name: z.string().nullish(),
  tool_call_id: z.string().nullish(),
  timestamp: z.number().nullish(),
  effect_disposition: z.string().nullish(),
  content: z.unknown(),
  display_kind: z.string().nullish(),
  display_metadata: HermesRowMetadataSchema,
});
export type StoredMessage = z.infer<typeof StoredMessageSchema>;

const StoredPageSchema = z.object({
  messages: z.array(StoredMessageSchema),
  pagination: z.object({ next_cursor: z.string().nullish() }),
});
export type StoredPage = z.infer<typeof StoredPageSchema>;

export interface StoredMessages {
  page(ref: HermesWorkRef, before: string | null, signal: AbortSignal): Promise<StoredPage>;
}

export interface StoredTail {
  readonly rows: readonly TurnRow[];
  readonly isWhole: boolean;
}

export interface StoredTurns {
  latest(ref: HermesWorkRef, signal: AbortSignal): Promise<StoredTail | null>;
}

const isShown = ({ role, content, display_kind: kind }: StoredMessage): boolean =>
  role !== 'assistant' || Boolean(kind) || (content ?? '') !== '';

export class HermesStoredMessages implements StoredMessages, StoredTurns {
  private readonly transport: HttpTransport;

  constructor(
    inner: HttpTransport,
    private readonly auth: HermesAuthClient,
    private readonly session: HermesSession,
    private readonly config: HermesAgentConfig,
  ) {
    const root = escapePath(hermesUrl(config.baseUrl, '/api/sessions').pathname);
    const path = new RegExp(`^${root}/[^/]+/messages$`);
    this.transport = new AllowlistTransport(inner, new URL(config.baseUrl).origin, [
      { method: 'GET', path, params: PARAMS },
    ]);
  }

  async page(ref: HermesWorkRef, before: string | null, signal: AbortSignal): Promise<StoredPage> {
    const params = { ...PAGE, ...(before === null ? {} : { before_cursor: before }) };
    return this.pageOf(await this.ask(ref, params, signal));
  }

  async latest(ref: HermesWorkRef, signal: AbortSignal): Promise<StoredTail | null> {
    let before: string | null = null;
    for (const limit of TAIL_LIMITS) {
      const params = {
        ...TAIL,
        limit: String(limit),
        ...(before === null ? {} : { before_cursor: before }),
      };
      const reply = await this.ask(ref, params, signal);
      if (reply.status === 404) {
        return null;
      }
      const { messages, pagination } = this.pageOf(reply);
      const rows = messages.filter(isShown);
      before = pagination.next_cursor ?? null;
      if (before === null || rows.some(isTurnRow)) {
        return { rows, isWhole: before === null };
      }
    }
    return { rows: [], isWhole: false };
  }

  private async ask(
    ref: HermesWorkRef,
    params: Readonly<Record<string, string>>,
    signal: AbortSignal,
  ): Promise<HttpReply> {
    const current = await this.session.current(this.config.baseUrl);
    const reply = await this.read(ref, params, current.accessToken, signal);
    if (reply.status !== 401) {
      return reply;
    }
    const renewed = await this.session.renew(this.auth, current);
    return this.read(ref, params, renewed.accessToken, signal);
  }

  private read(
    { sessionId, profile }: HermesWorkRef,
    params: Readonly<Record<string, string>>,
    accessToken: string,
    signal: AbortSignal,
  ): Promise<HttpReply> {
    const path = `/api/sessions/${encodeSegment(sessionId)}/messages`;
    const url = hermesUrl(this.config.baseUrl, path);
    url.search = new URLSearchParams({ ...params, profile }).toString();
    const headers = { authorization: `Bearer ${accessToken}` };
    return this.transport.send({ method: 'GET', url, headers, signal });
  }

  private pageOf({ status, text }: HttpReply): StoredPage {
    if (status !== 200) {
      throw new AgentSourceError('offline', `Hermes odpovedal chybou ${String(status)}.`);
    }
    return parseReply(parseJson(text), StoredPageSchema, 'Hermes');
  }
}
