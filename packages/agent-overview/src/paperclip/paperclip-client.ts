import type { z } from 'zod';
import { AgentSourceError } from '../core/agent-source-error';
import { AllowlistTransport } from '../http/allowlist-transport';
import type { HttpTransport } from '../http/http-transport';
import { parseJson, parseReply } from '../http/parse-reply';
import {
  PaperclipAgentsSchema,
  PaperclipAttentionSchema,
  type PaperclipCard,
  PaperclipCompaniesSchema,
  type PaperclipCompany,
  type PaperclipFinishedRun,
  PaperclipFinishedRunsSchema,
  PaperclipIssuesSchema,
  type PaperclipIssue,
  PaperclipLiveRunsSchema,
} from './paperclip-schemas';

const COMPANY = '^/api/companies/[0-9a-fA-F-]{36}';
const LIVE_LIMIT = 50;
const FINISHED_LIMIT = 100;
const MAX_FINISHED_PAGES = 5;
const CARD_LIMIT = 100;
const MAX_CARD_PAGES = 5;
const MAX_ISSUE_IDS = 100;

type Params = Readonly<Record<string, string>>;

export interface PaperclipHistoryRange {
  readonly since: Date;
  readonly isFull: boolean;
}

export interface PaperclipHistory {
  readonly runs: readonly PaperclipFinishedRun[];
  readonly isComplete: boolean;
}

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
        params: ['limit', 'offset', 'summary'],
      },
      {
        method: 'GET',
        path: new RegExp(`${COMPANY}/attention$`),
        params: ['view', 'limit', 'cursor'],
      },
      { method: 'GET', path: new RegExp(`${COMPANY}/issues$`), params: ['view', 'ids'] },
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

  async finishedRuns(
    companyId: string,
    { since, isFull }: PaperclipHistoryRange,
  ): Promise<PaperclipHistory> {
    const runs: PaperclipFinishedRun[] = [];
    let isPastWindow = false;
    for (let page = 0; page < MAX_FINISHED_PAGES; page += 1) {
      const next = await this.company(
        companyId,
        'heartbeat-runs',
        { limit: String(FINISHED_LIMIT), offset: String(runs.length), summary: 'true' },
        PaperclipFinishedRunsSchema,
      );
      runs.push(...next);
      const oldest = next.at(-1);
      if (oldest === undefined || next.length < FINISHED_LIMIT) {
        return { runs, isComplete: true };
      }
      isPastWindow = Date.parse(oldest.createdAt) < since.getTime();
      if (isPastWindow && !isFull) {
        return { runs, isComplete: true };
      }
    }
    return { runs, isComplete: isPastWindow };
  }

  async waitingCards(companyId: string): Promise<PaperclipCard[]> {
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
        return cards;
      }
      next = { cursor: nextCursor };
    }
    return cards;
  }

  async issues(companyId: string, ids: readonly string[]): Promise<PaperclipIssue[]> {
    const pages = Array.from({ length: Math.ceil(ids.length / MAX_ISSUE_IDS) }, (_, page) =>
      ids.slice(page * MAX_ISSUE_IDS, (page + 1) * MAX_ISSUE_IDS),
    );
    const issues = await Promise.all(
      pages.map((page) =>
        this.company(
          companyId,
          'issues',
          { view: 'index', ids: page.join(',') },
          PaperclipIssuesSchema,
        ),
      ),
    );
    return issues.flat();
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
    const url = new URL(path, this.origin);
    url.search = new URLSearchParams(params).toString();
    const reply = await this.transport.send({ method: 'GET', url, signal: this.signal });
    if (reply.status === 401 || reply.status === 403) {
      throw new AgentSourceError('signInRequired', 'Paperclip toto spojenie nepovolil.');
    }
    if (reply.status !== 200) {
      throw new AgentSourceError('offline', `Paperclip odpovedal chybou ${String(reply.status)}.`);
    }
    return parseReply(parseJson(reply.text), schema, 'Paperclip');
  }
}
