import { sendJson, type StubServer, startStubServer } from '@relay/config/test-infra';

export const COMPANY_ID = '11111111-1111-4111-8111-111111111111';
export const AGENT_ID = '22222222-2222-4222-8222-222222222222';

export const issueId = (index: number) =>
  `44444444-4444-4444-8444-${String(index).padStart(12, '0')}`;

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
  live: unknown[] = [];
  finished: unknown[] = [];
  cards: unknown[] = [];
  cardPageSize = 100;
  status = 200;
  private server: StubServer | null = null;

  async start(): Promise<this> {
    this.server = await startStubServer((request, _raw, response) => {
      const url = new URL(request.url ?? '', 'http://127.0.0.1');
      this.requests.push(`${request.method ?? ''} ${url.pathname}`);
      this.hosts.add(request.headers.host);
      if (this.status !== 200) {
        sendJson(response, this.status, { error: 'refused' });
        return;
      }
      sendJson(response, 200, this.body(url));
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

  private body(url: URL): unknown {
    const resource = url.pathname.replace(`/api/companies/${COMPANY_ID}/`, '');
    if (resource === 'live-runs') {
      return this.live;
    }
    if (resource === 'heartbeat-runs') {
      return this.finished;
    }
    if (resource === 'agents') {
      return [{ id: AGENT_ID, name: 'Robin', adapterConfig: { env: { SECRET: 'hidden' } } }];
    }
    if (resource === 'issues') {
      return (url.searchParams.get('ids') ?? '')
        .split(',')
        .map((id) => ({ id, title: `Úloha ${String(Number(id.slice(-12)))}`, identifier: null }));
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
