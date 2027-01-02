import type { ServerResponse } from 'node:http';
import { sendJson, type StubServer, startStubServer } from '@relay/config/test-infra';
import { BoardServer } from './paperclip-board/board-server';
import { BOARD_COMPANY_ID, PaperclipBoard, ROBIN_ID } from './paperclip-board/paperclip-board';

export const COMPANY_ID = BOARD_COMPANY_ID;
export const AGENT_ID = ROBIN_ID;

export const issueId = (index: number) =>
  `44444444-4444-4444-8444-${String(index).padStart(12, '0')}`;

const CLOSED = new Set(['done', 'cancelled']);

type StubRun = Readonly<Record<string, unknown>> & { readonly issueId?: string | null };

const withContext = ({ issueId, ...run }: StubRun) => ({ ...run, contextSnapshot: { issueId } });

export class PaperclipStub {
  readonly requests: string[] = [];
  readonly hosts = new Set<string | undefined>();
  companies: unknown = [
    { id: COMPANY_ID, name: 'Acme Demo', status: 'active', issuePrefix: 'ACM' },
    {
      id: '99999999-9999-4999-8999-999999999999',
      name: 'Archív',
      status: 'archived',
      issuePrefix: 'OLD',
    },
  ];
  live: StubRun[] = [];
  finished: StubRun[] = [];
  changedIssues: string[] = [];
  cards: unknown[] = [];
  cardPageSize = 100;
  readonly issueStatuses = new Map<string, string>();
  blockerAttention: unknown = undefined;
  status = 200;
  runStatus = 200;
  readonly board = new PaperclipBoard();
  readonly tasks = new BoardServer(this.board);
  readonly recoveringIssues = new Set<string>();
  readonly resolvedByReading: string[] = [];
  searchStatus = 200;
  private server: StubServer | null = null;

  async start(): Promise<this> {
    this.server = await startStubServer((request, _raw, response, bytes) => {
      const url = new URL(request.url ?? '', 'http://127.0.0.1');
      this.requests.push(`${request.method ?? ''} ${url.pathname}`);
      this.hosts.add(request.headers.host);
      if (this.status !== 200) {
        sendJson(response, this.status, { error: 'refused' });
        return;
      }
      if (url.pathname.endsWith('/search') && !url.searchParams.has('q')) {
        this.sendClosed(url, response);
        return;
      }
      void this.tasks.serve(request, url, bytes, response).then((isServed) => {
        if (!isServed) {
          this.sendOverview(request.method, url, response);
        }
      });
    });
    return this;
  }

  get url(): string {
    return this.server?.url ?? '';
  }

  get port(): number {
    return Number(new URL(this.url).port);
  }

  async stop(): Promise<void> {
    await this.server?.close();
  }

  private sendOverview(method: string | undefined, url: URL, response: ServerResponse): void {
    if (method !== 'GET') {
      sendJson(response, 404, { error: 'API route not found' });
      return;
    }
    if (url.pathname.endsWith('/agents') && url.search !== '') {
      sendJson(response, 400, { error: 'Unsupported query parameter' });
      return;
    }
    const runId = /^\/api\/heartbeat-runs\/([^/]+)$/.exec(url.pathname)?.[1];
    if (runId !== undefined && this.runStatus !== 200) {
      sendJson(response, this.runStatus, { error: 'refused' });
      return;
    }
    if (runId !== undefined) {
      const run = this.finished.find(({ id }) => id === runId);
      sendJson(response, run ? 200 : 404, run ? withContext(run) : { error: 'Not found' });
      return;
    }
    const view = url.searchParams.get('view');
    if (url.pathname.endsWith('/issues') && view !== null && view !== 'compact') {
      sendJson(response, 400, { error: "view must be 'compact' when provided" });
      return;
    }
    sendJson(response, 200, this.body(url));
  }

  private withStatus(url: URL) {
    const statuses = url.searchParams.get('status')?.split(',');
    return this.issues().filter(({ status }) => statuses?.includes(status) ?? true);
  }

  private sendClosed(url: URL, response: ServerResponse): void {
    if (this.searchStatus !== 200) {
      sendJson(response, this.searchStatus, { error: 'Search rate limit exceeded' });
      return;
    }
    const offset = Number(url.searchParams.get('offset') ?? 0);
    const end = offset + Number(url.searchParams.get('limit') ?? 20);
    const found = this.withStatus(url);
    sendJson(response, 200, {
      results: found.slice(offset, end).map((issue) => ({ id: issue.id, type: 'issue', issue })),
      hasMore: found.length > end,
    });
  }

  private listIssues(url: URL) {
    const offset = Number(url.searchParams.get('offset') ?? 0);
    const limit = Number(url.searchParams.get('limit') ?? 500);
    const page = this.withStatus(url).slice(offset, offset + limit);
    page
      .filter(({ id, status }) => CLOSED.has(status) && this.recoveringIssues.delete(id))
      .forEach(({ id }) => {
        this.resolvedByReading.push(id);
      });
    return page;
  }

  private issues() {
    const ids = [...this.live, ...this.finished].flatMap(({ issueId: id }) => (id ? [id] : []));
    return [...new Set([...this.changedIssues, ...ids])].map((id) => ({
      id,
      title: `Úloha ${String(Number(id.slice(-12)))}`,
      identifier: `ACM-${String(Number(id.slice(-12)))}`,
      status: this.issueStatuses.get(id) ?? 'in_progress',
      blockerAttention: this.blockerAttention,
      updatedAt: this.changedIssues.includes(id) ? 'later' : 'earlier',
    }));
  }

  private body(url: URL): unknown {
    const resource = url.pathname.replace(`/api/companies/${COMPANY_ID}/`, '');
    if (resource === 'live-runs') {
      return this.live;
    }
    if (resource === 'heartbeat-runs') {
      const limit = Number(url.searchParams.get('limit') ?? Number.POSITIVE_INFINITY);
      return this.finished.slice(0, Math.min(limit, 1_000)).map(withContext);
    }
    if (resource === 'agents') {
      return this.board.agents.map((agent) => ({
        ...agent,
        adapterConfig: { env: { SECRET: 'hidden' } },
      }));
    }
    if (resource === 'issues') {
      return this.listIssues(url);
    }
    if (resource === 'attention') {
      const start = Number(url.searchParams.get('cursor') ?? 0);
      const end = start + this.cardPageSize;
      return {
        items: this.cards.slice(start, end),
        nextCursor: end < this.cards.length ? String(end) : null,
      };
    }
    return this.companies;
  }
}
