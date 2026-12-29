import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { text } from 'node:stream/consumers';
import { WebSocketServer, type WebSocket } from 'ws';

export interface RecordedRequest {
  method: string;
  path: string;
  authorization: string | null;
  body: unknown;
}

export interface GatewayFrame {
  op: number;
  d: unknown;
}

export type FakeReply = { status: number; body?: unknown } | null;
export type RequestOverride = (request: RecordedRequest) => FakeReply | Promise<FakeReply>;

const API_PREFIX = '/api/v10';
const SESSION_ID = 'fake-session';

export class FakeDiscord {
  readonly requests: RecordedRequest[] = [];
  readonly frames: GatewayFrame[] = [];
  readonly identifiedAt: number[] = [];
  override: RequestOverride = () => null;
  closeOnIdentify: number | null = null;
  startLimit = { total: 1000, remaining: 999, reset_after: 0, max_concurrency: 1 };
  connections = 0;
  upgradeAttempts = 0;
  refuseUpgrades = false;
  upgradeGate: Promise<unknown> = Promise.resolve();

  private readonly missed: unknown[] = [];
  private readonly server: Server;
  private readonly sockets: WebSocketServer;
  private live: WebSocket | null = null;
  private sequence = 0;

  constructor() {
    this.server = createServer((request, response) => void this.serve(request, response));
    this.sockets = new WebSocketServer({
      server: this.server,
      verifyClient: (_info, decide) => void this.decideUpgrade(decide),
    });
    this.sockets.on('connection', (socket) => {
      this.accept(socket);
    });
  }

  get apiUrl(): string {
    return `http://127.0.0.1:${this.port}/api`;
  }

  async listen(port = 0): Promise<void> {
    await new Promise<void>((resolve) => {
      this.server.listen(port, '127.0.0.1', resolve);
    });
  }

  async close(): Promise<void> {
    for (const socket of this.sockets.clients) {
      socket.terminate();
    }
    this.server.closeAllConnections();
    await new Promise((resolve) => this.server.close(resolve));
  }

  sendInteraction(payload: unknown): void {
    if (this.live === null) {
      this.missed.push(payload);
      return;
    }
    this.dispatch(this.live, 'INTERACTION_CREATE', payload);
  }

  dropConnection(code: number | null): void {
    const socket = this.live;
    this.live = null;
    if (code === null) {
      socket?.terminate();
      return;
    }
    socket?.close(code);
  }

  dropEveryConnection(code: number): void {
    this.live = null;
    for (const socket of this.sockets.clients) {
      socket.close(code);
    }
  }

  stopReading(): void {
    this.live?.pause();
  }

  invalidateSession(): void {
    const socket = this.live;
    this.live = null;
    socket?.send(JSON.stringify({ op: 9, d: false, s: null, t: null }));
  }

  get identifies(): number {
    return this.frames.filter(({ op }) => op === 2).length;
  }

  get resumes(): number {
    return this.frames.filter(({ op }) => op === 6).length;
  }

  callbacks(interactionId: string): RecordedRequest[] {
    return this.requests.filter(({ path }) => path.startsWith(`/interactions/${interactionId}/`));
  }

  edits(token: string): RecordedRequest[] {
    return this.requests.filter(({ method, path }) => method === 'PATCH' && path.includes(token));
  }

  get openSockets(): number {
    return this.sockets.clients.size;
  }

  private async decideUpgrade(decide: (accepted: boolean, code?: number) => void): Promise<void> {
    this.upgradeAttempts += 1;
    await this.upgradeGate;
    decide(!this.refuseUpgrades, 503);
  }

  private get port(): number {
    return (this.server.address() as AddressInfo).port;
  }

  private async serve(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const raw = await text(request);
    const recorded: RecordedRequest = {
      method: request.method ?? '',
      path: (request.url ?? '').slice(API_PREFIX.length),
      authorization: request.headers.authorization ?? null,
      body: raw === '' ? null : JSON.parse(raw),
    };
    this.requests.push(recorded);
    const reply = (await this.override(recorded)) ?? this.defaultReply(recorded);
    response.statusCode = reply.status;
    if (reply.body === undefined) {
      response.end();
      return;
    }
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify(reply.body));
  }

  private defaultReply({ method, path, body }: RecordedRequest): {
    status: number;
    body?: unknown;
  } {
    if (path === '/gateway/bot') {
      return {
        status: 200,
        body: {
          url: `ws://127.0.0.1:${this.port}`,
          shards: 1,
          session_start_limit: this.startLimit,
        },
      };
    }
    if (path.endsWith('/callback')) {
      return { status: 204 };
    }
    if (method === 'PUT' && Array.isArray(body)) {
      const commands = body as { name: string }[];
      return {
        status: 200,
        body: commands.map(({ name }, index) => ({ id: String(index + 1), name })),
      };
    }
    return { status: 200, body: { id: '1' } };
  }

  private accept(socket: WebSocket): void {
    this.connections += 1;
    socket.on('message', (data: Buffer) => {
      const frame = JSON.parse(data.toString()) as GatewayFrame;
      this.frames.push(frame);
      this.answer(socket, frame);
    });
    socket.send(JSON.stringify({ op: 10, d: { heartbeat_interval: 45_000 }, s: null, t: null }));
  }

  private answer(socket: WebSocket, { op }: GatewayFrame): void {
    if (op === 1) {
      socket.send(JSON.stringify({ op: 11 }));
      return;
    }
    if (op === 2) {
      this.identifiedAt.push(performance.now());
    }
    if (op === 2 && this.closeOnIdentify !== null) {
      socket.close(this.closeOnIdentify);
      return;
    }
    if (op === 2) {
      this.live = socket;
      this.dispatch(socket, 'READY', {
        v: 10,
        session_id: SESSION_ID,
        resume_gateway_url: `ws://127.0.0.1:${this.port}`,
        guilds: [],
      });
      return;
    }
    if (op === 6) {
      this.live = socket;
      for (const payload of this.missed.splice(0)) {
        this.dispatch(socket, 'INTERACTION_CREATE', payload);
      }
      this.dispatch(socket, 'RESUMED', {});
    }
  }

  private dispatch(socket: WebSocket, type: string, payload: unknown): void {
    this.sequence += 1;
    socket.send(JSON.stringify({ op: 0, t: type, s: this.sequence, d: payload }));
  }
}
