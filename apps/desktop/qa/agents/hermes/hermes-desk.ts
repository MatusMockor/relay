import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readBody, sendJson } from '@relay/config/test-infra';
import { parseJsonOrNull } from '@relay/local-runtime';
import { type WebSocket, WebSocketServer } from 'ws';
import { z } from 'zod';
import { HermesDeskState } from './hermes-desk-state';
import { callHermes, type HermesClient, hermesMethods } from './hermes-rpc';
import { HermesSignIn } from './hermes-sign-in';
import { isStoredRead, storedRows } from './hermes-stored-rows';
import type { DeskReply } from '../paperclip/desk-reply';

const CallSchema = z.object({
  id: z.number(),
  method: z.string(),
  params: z.record(z.string(), z.unknown()).default({}),
});
type HermesCall = z.infer<typeof CallSchema>;

const WRITES: readonly string[] = [
  'session.create',
  'session.interrupt',
  'prompt.submit',
  'approval.respond',
  'clarify.respond',
  'clarify.lock',
  'file.attach',
  'image.attach_bytes',
];

export class HermesDesk extends HermesDeskState {
  readonly calls: HermesCall[] = [];
  readonly paths: string[] = [];
  readonly signIn = new HermesSignIn();
  isReachable = true;
  lostWrite: string | null = null;
  private readonly methods = hermesMethods(this);
  private readonly sockets = new WebSocketServer({
    noServer: true,
    handleProtocols: () => 'hermes-gateway-v1',
  });
  private readonly http: Server = createServer((request, response) => {
    void readBody(request).then((raw) => {
      this.paths.push(`${request.method ?? ''} ${request.url ?? ''}`);
      if (!this.isReachable) {
        response.destroy();
        return;
      }
      const { status, body } = this.answer(request, raw);
      sendJson(response, status, body);
    });
  });

  get writes(): HermesCall[] {
    return this.calls.filter(({ method }) => WRITES.includes(method));
  }

  get url(): string {
    return `http://127.0.0.1:${String((this.http.address() as AddressInfo).port)}`;
  }

  get connections(): number {
    return this.sockets.clients.size;
  }

  async start(): Promise<this> {
    this.http.on('upgrade', (request, socket, head) => {
      if (!this.isReachable || !this.signIn.accepts(request)) {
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

  setReachable(isReachable: boolean): void {
    this.isReachable = isReachable;
    if (!isReachable) {
      this.dropConnections();
    }
  }

  dropConnections(): void {
    this.sockets.clients.forEach((client) => {
      client.terminate();
    });
  }

  async stop(): Promise<void> {
    this.dropConnections();
    this.http.closeAllConnections();
    await new Promise<void>((resolve) => {
      this.http.close(() => {
        resolve();
      });
    });
  }

  private answer(request: IncomingMessage, raw: string): DeskReply {
    const url = request.url ?? '';
    if (!isStoredRead(request.method, url)) {
      return this.signIn.answer(request, raw);
    }
    return this.signIn.knows(request) ? storedRows(this, url) : { status: 401, body: {} };
  }

  private serve(socket: WebSocket): void {
    const client: HermesClient = {
      subscriptions: new Set(),
      send: (params) => {
        socket.send(JSON.stringify({ jsonrpc: '2.0', method: 'event', params }));
      },
    };
    client.send({ type: 'gateway.ready', payload: {} });
    socket.on('message', (data) => {
      const { data: call } = CallSchema.safeParse(
        parseJsonOrNull((data as Buffer).toString('utf8')),
      );
      if (call === undefined) {
        socket.close(1002, 'invalid_frame');
        return;
      }
      this.calls.push(call);
      const reply = callHermes(this.methods, call.method, call.params, client);
      if (call.method === this.lostWrite) {
        socket.terminate();
        return;
      }
      socket.send(JSON.stringify({ jsonrpc: '2.0', id: call.id, ...reply }));
    });
    socket.on('close', () => {
      client.subscriptions.forEach((subscription) => {
        this.conversations.forEach((conversation) => conversation.leave(subscription));
      });
    });
  }
}
