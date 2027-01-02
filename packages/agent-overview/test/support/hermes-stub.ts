import type { IncomingMessage } from 'node:http';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readBody, sendJson } from '@relay/config/test-infra';
import { type WebSocket, WebSocketServer } from 'ws';
import { HermesGatewayStub } from './hermes-gateway-stub';
import { storedResults } from './hermes-results-stub';
import { listed } from './hermes-listing-stub';
import { ReplyHolds } from './reply-holds';

export interface HermesStubProfile {
  readonly displayName?: string;
  readonly active?: readonly Record<string, unknown>[];
  readonly live?: readonly Record<string, unknown>[];
  readonly stored?: readonly Record<string, unknown>[];
  readonly fails?: boolean;
}

interface RpcCall {
  readonly id: number;
  readonly method: string;
  readonly params: Record<string, unknown>;
}

export class HermesStub {
  readonly holds = new ReplyHolds();
  readonly gateway = new HermesGatewayStub();
  readonly calls: RpcCall[] = [];
  readonly paths: string[] = [];
  readonly origins: (string | undefined)[] = [];
  readonly profiles = new Map<string, HermesStubProfile>();
  accessToken = 'access-1';
  refreshToken = 'refresh-1';
  authorizationCode = 'code-1';
  isSilent = false;
  isGatewayDown = false;
  hidesResults = false;
  readonly brokenResults = new Set<string>();
  lossCode: number | null = null;
  private rotations = 1;
  private readonly tickets = new Set<string>();
  private readonly http: Server = createServer((request, response) => {
    void readBody(request).then(async (raw) => {
      this.paths.push(`${request.method ?? ''} ${request.url ?? ''}`);
      const { status, body } = this.answer(request, raw);
      await this.holds.pass(request.url ?? '');
      sendJson(response, status, body);
    });
  });
  private readonly sockets = new WebSocketServer({
    noServer: true,
    handleProtocols: () => 'hermes-gateway-v1',
  });

  async start(): Promise<this> {
    this.http.on('upgrade', (request, socket, head) => {
      this.origins.push(request.headers.origin);
      if (!this.accepts(request)) {
        socket.destroy();
        return;
      }
      this.sockets.handleUpgrade(request, socket, head, (client) => {
        this.serve(client);
      });
    });
    await new Promise<void>((resolve) => this.http.listen(0, '127.0.0.1', resolve));
    return this;
  }

  get url(): string {
    return `http://127.0.0.1:${String((this.http.address() as AddressInfo).port)}`;
  }

  async stop(): Promise<void> {
    this.sockets.clients.forEach((client) => {
      client.terminate();
    });
    this.http.closeAllConnections();
    await new Promise<void>((resolve) => {
      this.http.close(() => {
        resolve();
      });
    });
  }

  get openSockets(): number {
    return this.sockets.clients.size;
  }

  drop(): void {
    this.sockets.clients.forEach((client) => {
      client.terminate();
    });
  }

  private answer(request: IncomingMessage, raw: string): { status: number; body: unknown } {
    if (request.url === '/api/auth/ws-ticket') {
      if (request.headers.authorization !== `Bearer ${this.accessToken}`) {
        return { status: 401, body: {} };
      }
      const ticket = `ticket-${String(this.tickets.size + 1)}`;
      this.tickets.add(ticket);
      return { status: 200, body: { ticket, ttl_seconds: 30 } };
    }
    if (request.method === 'GET') {
      return request.headers.authorization === `Bearer ${this.accessToken}`
        ? this.stored(request.url ?? '')
        : { status: 401, body: {} };
    }
    const body = JSON.parse(raw) as Record<string, string>;
    if (request.url === '/auth/native/token') {
      return body.code === this.authorizationCode ? this.issue() : { status: 400, body: {} };
    }
    return body.refresh_token === this.refreshToken ? this.issue() : { status: 401, body: {} };
  }

  private stored(target: string): { status: number; body: unknown } {
    if ([...this.brokenResults].some((id) => target.startsWith(`/api/sessions/${id}/`))) {
      return { status: 503, body: {} };
    }
    return this.hidesResults ? { status: 404, body: {} } : storedResults(this.gateway.all, target);
  }

  private issue() {
    this.rotations += 1;
    this.accessToken = `access-${String(this.rotations)}`;
    this.refreshToken = `refresh-${String(this.rotations)}`;
    return {
      status: 200,
      body: { access_token: this.accessToken, refresh_token: this.refreshToken },
    };
  }

  private accepts(request: IncomingMessage): boolean {
    const protocols = (request.headers['sec-websocket-protocol'] ?? '').split(/,\s*/);
    const ticket = protocols
      .find((protocol) => protocol.startsWith('hermes-gateway-ticket.'))
      ?.slice('hermes-gateway-ticket.'.length);
    return (
      request.url === '/api/ws' &&
      protocols.includes('hermes-gateway-v1') &&
      ticket !== undefined &&
      this.tickets.delete(ticket)
    );
  }

  private serve(client: WebSocket): void {
    if (this.isGatewayDown) {
      client.once('message', () => {
        client.close(4513, 'gateway_unavailable: not_running');
      });
      return;
    }
    client.send(
      JSON.stringify({ jsonrpc: '2.0', method: 'event', params: { type: 'gateway.ready' } }),
    );
    client.on('close', () => {
      this.gateway.forget(client);
    });
    client.on('message', (data) => {
      const call = JSON.parse((data as Buffer).toString('utf8')) as RpcCall;
      this.calls.push(call);
      if (this.isSilent) {
        return;
      }
      const answer = this.gateway.answer(client, call) ?? this.result(call);
      if (this.gateway.loses(call.method)) {
        this.cut(client);
        return;
      }
      client.send(JSON.stringify({ jsonrpc: '2.0', id: call.id, ...answer }));
    });
  }

  private cut(client: WebSocket): void {
    if (this.lossCode === null) {
      client.terminate();
      return;
    }
    client.close(this.lossCode);
  }

  private result({ method, params }: RpcCall) {
    if (method === 'profiles.list') {
      const profiles = [...this.profiles].map(([name, { displayName }]) => ({
        name,
        display_name: displayName ?? null,
      }));
      return { result: { profiles } };
    }
    const profile = this.profiles.get(String(params.profile));
    if (profile === undefined || profile.fails === true) {
      return { error: { code: 4001, message: 'refused', data: { reason: 'not_found' } } };
    }
    if (method === 'session.active_list') {
      const live = this.gateway.activeRows(String(params.profile));
      return { result: { sessions: [...(profile.active ?? []), ...live] } };
    }
    const known = this.gateway.storedRows(String(params.profile), params);
    return listed(
      [...(profile[params.scope === 'live' ? 'live' : 'stored'] ?? []), ...known],
      params,
    );
  }
}
