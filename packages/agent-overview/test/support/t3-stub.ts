import { createHash } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { type StubServer, startStubServer } from '@relay/config/test-infra';
import { ReplyHolds } from './reply-holds';

export interface StubThread {
  readonly threadId: string;
  readonly projectId?: string;
  readonly title: string;
  readonly status: string;
  readonly waitingForInput?: boolean;
  readonly latestRunId?: string | null;
  readonly settled?: boolean;
  readonly archivedAt?: string;
  readonly updatedAt: string;
}

export interface StubEnvironment {
  readonly label: string;
  readonly status: string;
  readonly threads: readonly StubThread[];
  readonly failure?: string;
}

interface RpcMessage {
  readonly id?: number;
  readonly method: string;
  readonly params?: { readonly name?: string; readonly arguments?: Record<string, unknown> };
}

export class T3Stub {
  readonly holds = new ReplyHolds();
  readonly calls: { tool: string; input: Record<string, unknown> }[] = [];
  readonly oauthCalls: string[] = [];
  readonly origins: (string | undefined)[] = [];
  readonly environments = new Map<string, StubEnvironment>();
  token = 't3-token';
  sessionsOpened = 0;
  pageSize = 100;
  useEventStream = false;
  grantedScope = 'orchestration:read';
  pairingCode = 'READ-ABC';
  decision: Record<string, unknown> = {};
  private session = '';
  private challenge = '';
  private server: StubServer | null = null;

  async start(): Promise<this> {
    this.server = await startStubServer((request, raw, response) => {
      void this.holds.pass(request.url ?? '').then(() => {
        this.handle(request, raw, response);
      });
    });
    return this;
  }

  get url(): string {
    return this.server?.url ?? '';
  }

  get mcpUrl(): string {
    return `${this.url}/mcp`;
  }

  async stop(): Promise<void> {
    await this.server?.close();
  }

  forgetSession(): void {
    this.session = '';
  }

  private handle(request: IncomingMessage, raw: string, response: ServerResponse): void {
    this.origins.push(request.headers.origin);
    const path = request.url ?? '';
    if (path.startsWith('/oauth/mcp/')) {
      this.oauth(path.slice('/oauth/mcp/'.length), raw, response);
      return;
    }
    if (request.headers.authorization !== `Bearer ${this.token}`) {
      this.json(response, 401, { error: 'invalid_mcp_credential' });
      return;
    }
    const message = JSON.parse(raw) as RpcMessage;
    if (message.method === 'initialize') {
      this.sessionsOpened += 1;
      this.session = `session-${String(this.sessionsOpened)}`;
      response.setHeader('mcp-session-id', this.session);
      this.json(response, 200, { jsonrpc: '2.0', id: message.id, result: {} });
      return;
    }
    if (request.headers['mcp-session-id'] !== this.session || this.session === '') {
      this.json(response, 404, {});
      return;
    }
    if (message.method.startsWith('notifications/')) {
      response.writeHead(202).end();
      return;
    }
    this.tool(message, response);
  }

  private tool(message: RpcMessage, response: ServerResponse): void {
    const tool = message.params?.name ?? '';
    const input = message.params?.arguments ?? {};
    this.calls.push({ tool, input });
    const target = typeof input.environmentId === 'string' ? input.environmentId : 'env-own';
    const environment = this.environments.get(target);
    if (environment?.failure !== undefined) {
      const text = JSON.stringify({ _tag: 'OrchestratorMcpFailure', code: environment.failure });
      this.reply(response, message, { isError: true, content: [{ type: 'text', text }] });
      return;
    }
    this.reply(response, message, { structuredContent: this.content(tool, input, environment) });
  }

  private content(tool: string, input: Record<string, unknown>, environment?: StubEnvironment) {
    if (tool === 't3_environment_links') {
      const links = [...this.environments]
        .filter(([environmentId]) => environmentId !== 'env-own')
        .map(([environmentId, { label, status }]) => ({ environmentId, label, status }));
      return { environmentId: 'env-own', links, notListed: '' };
    }
    if (tool === 't3_project_list') {
      return { projects: [{ id: 'project-1', title: 'Acme' }], nextCursor: null };
    }
    const statuses = input.statuses as string[];
    const matching = (environment?.threads ?? []).filter(
      (thread) =>
        statuses.includes(thread.status) &&
        (thread.archivedAt !== undefined) === (input.archived ?? false) &&
        (input.settled === undefined || (thread.settled ?? false) === input.settled),
    );
    const cursor = Number(input.cursor ?? 0);
    const end = cursor + this.pageSize;
    return {
      projectId: null,
      threads: matching.slice(cursor, end),
      nextCursor: end < matching.length ? end : null,
      total: matching.length,
    };
  }

  private oauth(step: string, raw: string, response: ServerResponse): void {
    this.oauthCalls.push(step);
    if (step === 'register') {
      this.json(response, 201, { client_id: 'client-1' });
      return;
    }
    if (step === 'decision') {
      const body = JSON.parse(raw) as {
        authorization: Record<string, string>;
        decision: Record<string, unknown>;
      };
      this.decision = body.decision;
      this.challenge = body.authorization.code_challenge ?? '';
      if (body.decision.code !== this.pairingCode) {
        this.json(response, 400, { message: 'unknown code' });
        return;
      }
      const state = body.authorization.state ?? '';
      this.json(response, 200, {
        redirectTo: `http://127.0.0.1/callback?code=code-1&state=${state}`,
      });
      return;
    }
    if (step === 'token') {
      const verifier = new URLSearchParams(raw).get('code_verifier') ?? '';
      const challenge = createHash('sha256').update(verifier).digest('base64url');
      const status = challenge === this.challenge ? 200 : 400;
      this.json(response, status, {
        access_token: this.token,
        token_type: 'Bearer',
        expires_in: 3600,
        scope: this.grantedScope,
      });
      return;
    }
    this.json(response, 200, {});
  }

  private reply(response: ServerResponse, message: RpcMessage, result: unknown): void {
    const payload = { jsonrpc: '2.0', id: message.id, result };
    if (!this.useEventStream) {
      this.json(response, 200, payload);
      return;
    }
    response.writeHead(200, { 'content-type': 'text/event-stream' });
    response.end(`event: message\ndata: ${JSON.stringify(payload)}\n\n`);
  }

  private json(response: ServerResponse, status: number, body: unknown): void {
    response.writeHead(status, { 'content-type': 'application/json' });
    response.end(JSON.stringify(body));
  }
}
