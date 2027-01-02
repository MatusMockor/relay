import type { z } from 'zod';
import { AgentSourceError } from '../core/agent-source-error';
import { encodeSegment } from '../core/url-segment';
import { AllowlistTransport } from '../http/allowlist-transport';
import type { HttpReply, HttpTransport } from '../http/http-transport';
import { parseJson, parseReply } from '../http/parse-reply';
import {
  PaperclipAgentsSchema,
  PaperclipAttentionSchema,
  type PaperclipCard,
  type PaperclipClosedPage,
  PaperclipClosedPageSchema,
  PaperclipCompaniesSchema,
  type PaperclipCompany,
  type PaperclipFinishedRun,
  PaperclipFinishedRunSchema,
  PaperclipFinishedRunsSchema,
  PaperclipIssuesSchema,
  type PaperclipIssue,
  PaperclipLiveRunsSchema,
} from './paperclip-schemas';

const COMPANY = '^/api/companies/[0-9a-fA-F-]{36}';
export const LIVE_LIMIT = 50;
const CARD_LIMIT = 100;
const MAX_CARD_PAGES = 5;
const OPEN_STATUSES = 'backlog,todo,in_progress,in_review,blocked';
const CLOSED_STATUSES = 'done,cancelled';

export interface PaperclipCards {
  readonly cards: readonly PaperclipCard[];
  readonly isComplete: boolean;
}

type Params = Readonly<Record<string, string>>;

export class PaperclipClient {
  private readonly transport: HttpTransport;

  constructor(
    inner: HttpTransport,
    private readonly origin: string,
    private readonly signal: AbortSignal,
  ) {
    this.transport = new AllowlistTransport(inner, origin, [
      { method: 'GET', path: /^\/api\/companies$/ },
      { method: 'GET', path: new RegExp(`${COMPANY}/agents$`) },
      { method: 'GET', path: new RegExp(`${COMPANY}/live-runs$`), params: ['limit'] },
      {
        method: 'GET',
        path: new RegExp(`${COMPANY}/heartbeat-runs$`),
        params: ['limit', 'summary'],
      },
      { method: 'GET', path: /^\/api\/heartbeat-runs\/[\w-]+$/ },
      {
        method: 'GET',
        path: new RegExp(`${COMPANY}/attention$`),
        params: ['view', 'limit', 'cursor'],
      },
      {
        method: 'GET',
        path: new RegExp(`${COMPANY}/issues$`),
        params: [
          'view',
          'status',
          'limit',
          'offset',
          'sortField',
          'sortDir',
          'includePluginOperations',
        ],
      },
      {
        method: 'GET',
        path: new RegExp(`${COMPANY}/search$`),
        params: ['scope', 'status', 'sort', 'limit', 'offset'],
      },
    ]);
  }

  companies(): Promise<PaperclipCompany[]> {
    return this.get('/api/companies', {}, PaperclipCompaniesSchema);
  }

  agents(companyId: string) {
    return this.company(companyId, 'agents', {}, PaperclipAgentsSchema);
  }

  liveRuns(companyId: string) {
    return this.company(
      companyId,
      'live-runs',
      { limit: String(LIVE_LIMIT) },
      PaperclipLiveRunsSchema,
    );
  }

  newestRuns(companyId: string, limit: number): Promise<PaperclipFinishedRun[]> {
    return this.company(
      companyId,
      'heartbeat-runs',
      { limit: String(limit), summary: 'true' },
      PaperclipFinishedRunsSchema,
    );
  }

  async run(runId: string): Promise<PaperclipFinishedRun | null> {
    const reply = await this.send(`/api/heartbeat-runs/${encodeSegment(runId)}`, {});
    return reply.status === 404 ? null : this.parse(reply, PaperclipFinishedRunSchema);
  }

  async waitingCards(companyId: string): Promise<PaperclipCards> {
    const cards: PaperclipCard[] = [];
    let next: Params = {};
    for (let page = 0; page < MAX_CARD_PAGES; page += 1) {
      const { items, nextCursor } = await this.company(
        companyId,
        'attention',
        { view: 'mine', limit: String(CARD_LIMIT), ...next },
        PaperclipAttentionSchema,
      );
      cards.push(...items);
      if (nextCursor === null) {
        return { cards, isComplete: true };
      }
      next = { cursor: nextCursor };
    }
    return { cards, isComplete: false };
  }

  openIssues(companyId: string, limit: number, offset = 0): Promise<PaperclipIssue[]> {
    return this.company(
      companyId,
      'issues',
      {
        view: 'compact',
        status: OPEN_STATUSES,
        limit: String(limit),
        offset: String(offset),
        sortField: 'updated',
        sortDir: 'desc',
        includePluginOperations: 'true',
      },
      PaperclipIssuesSchema,
    );
  }

  closedIssues(companyId: string, limit: number, offset: number): Promise<PaperclipClosedPage> {
    return this.company(
      companyId,
      'search',
      {
        scope: 'issues',
        status: CLOSED_STATUSES,
        sort: 'updated',
        limit: String(limit),
        offset: String(offset),
      },
      PaperclipClosedPageSchema,
    );
  }

  private company<Schema extends z.ZodType>(
    companyId: string,
    resource: string,
    params: Params,
    schema: Schema,
  ): Promise<z.output<Schema>> {
    return this.get(`/api/companies/${companyId}/${resource}`, params, schema);
  }

  private async get<Schema extends z.ZodType>(
    path: string,
    params: Params,
    schema: Schema,
  ): Promise<z.output<Schema>> {
    return this.parse(await this.send(path, params), schema);
  }

  private send(path: string, params: Params): Promise<HttpReply> {
    const url = new URL(path, this.origin);
    url.search = new URLSearchParams(params).toString();
    return this.transport.send({ method: 'GET', url, signal: this.signal });
  }

  private parse<Schema extends z.ZodType>(reply: HttpReply, schema: Schema): z.output<Schema> {
    if (reply.status === 401 || reply.status === 403) {
      throw new AgentSourceError('signInRequired', 'Paperclip toto spojenie nepovolil.');
    }
    if (reply.status !== 200) {
      throw new AgentSourceError('offline', `Paperclip odpovedal chybou ${String(reply.status)}.`);
    }
    return parseReply(parseJson(reply.text), schema, 'Paperclip');
  }
}
