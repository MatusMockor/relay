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

const PAGE = {
  limit: '200',
  order: 'latest',
  include_compacted: 'true',
  inline_images: 'false',
  tool_preview_chars: '8192',
};
const PARAMS = [...Object.keys(PAGE), 'profile', 'before_cursor'];

const StoredMessageSchema = z.object({
  role: z.string(),
  tool_name: z.string().nullish(),
  tool_call_id: z.string().nullish(),
  timestamp: z.number().nullish(),
  effect_disposition: z.string().nullish(),
  content: z.unknown(),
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

export class HermesStoredMessages implements StoredMessages {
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
    const current = await this.session.current(this.config.baseUrl);
    const reply = await this.read(ref, before, current.accessToken, signal);
    if (reply.status !== 401) {
      return this.pageOf(reply);
    }
    const renewed = await this.session.renew(this.auth, current);
    return this.pageOf(await this.read(ref, before, renewed.accessToken, signal));
  }

  private read(
    { sessionId, profile }: HermesWorkRef,
    before: string | null,
    accessToken: string,
    signal: AbortSignal,
  ): Promise<HttpReply> {
    const path = `/api/sessions/${encodeSegment(sessionId)}/messages`;
    const url = hermesUrl(this.config.baseUrl, path);
    url.search = new URLSearchParams({ ...PAGE, profile }).toString();
    if (before !== null) {
      url.searchParams.set('before_cursor', before);
    }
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
