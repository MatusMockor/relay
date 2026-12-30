import { once } from 'node:events';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readBody, sendEmpty } from './http';
import { FakeT3Mcp } from './mcp';
import {
  type FakeAccess,
  type FakeEnvironment,
  type FakeFault,
  type FakeThread,
  fakeEnvironment,
} from './model';
import { FakeT3OAuth } from './oauth';
import { FakeT3State } from './state';
import { FakeT3Tools } from './tools';

const UPLOAD_PREFIX = '/api/attachments/upload/';

export interface FakeT3ServerOptions {
  environmentId?: string;
}

export class FakeT3Server {
  readonly state: FakeT3State;
  private readonly server: Server;
  private readonly oauth: FakeT3OAuth;
  private readonly mcp: FakeT3Mcp;
  private port = 0;
  private answers: Promise<void> = Promise.resolve();

  private constructor(options: FakeT3ServerOptions) {
    const origin = (): string => this.origin;
    this.state = new FakeT3State(options.environmentId ?? 'env-local');
    this.oauth = new FakeT3OAuth(this.state, origin);
    this.mcp = new FakeT3Mcp(this.state, new FakeT3Tools(this.state, origin), origin);
    this.server = createServer((request, response) => {
      this.answers
        .then(() => this.route(request, response))
        .catch(() => {
          response.destroy();
        });
    });
  }

  static async start(options: FakeT3ServerOptions = {}): Promise<FakeT3Server> {
    const fake = new FakeT3Server(options);
    await fake.listen();
    return fake;
  }

  get origin(): string {
    return `http://127.0.0.1:${this.port}`;
  }

  get mcpUrl(): string {
    return `${this.origin}/mcp`;
  }

  get threads(): readonly FakeThread[] {
    return this.state.threads;
  }

  addPairingCode(code: string): void {
    this.state.pairingCodes.add(code);
  }

  issueToken(access: FakeAccess = 'auto-accept-edits'): string {
    return this.state.issueSession(access).token;
  }

  revokeTokens(): void {
    this.state.sessions.clear();
  }

  forgetMcpSessions(): void {
    this.state.mcpSessions.clear();
  }

  linkMachine(overrides: Partial<FakeEnvironment> = {}): FakeEnvironment {
    const environment = fakeEnvironment(overrides);
    this.state.linked.push(environment);
    return environment;
  }

  failNext(tool: string, fault: FakeFault): void {
    this.state.addFault(tool, fault);
  }

  holdAnswers(): () => void {
    let release = (): void => undefined;
    this.answers = new Promise((resolve) => {
      release = resolve;
    });
    return () => {
      release();
    };
  }

  callsTo(tool: string): Record<string, unknown>[] {
    return this.state.calls.filter((call) => call.tool === tool).map((call) => call.arguments);
  }

  async stop(): Promise<void> {
    if (!this.server.listening) {
      return;
    }
    const closed = once(this.server, 'close');
    this.server.close();
    this.server.closeAllConnections();
    await closed;
  }

  async listen(): Promise<void> {
    this.server.listen(this.port, '127.0.0.1');
    await once(this.server, 'listening');
    this.port = (this.server.address() as AddressInfo).port;
  }

  private async route(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const path = new URL(request.url ?? '/', this.origin).pathname;
    if (path === '/mcp') {
      await this.mcp.handle(request, response);
      return;
    }
    if (path.startsWith('/oauth/mcp/')) {
      await this.oauth.handle(path, request, response);
      return;
    }
    if (path.startsWith(UPLOAD_PREFIX)) {
      await this.receiveUpload(path.slice(UPLOAD_PREFIX.length), request, response);
      return;
    }
    sendEmpty(response, 404);
  }

  private async receiveUpload(
    attachmentId: string,
    request: IncomingMessage,
    response: ServerResponse,
  ): Promise<void> {
    const bytes = await readBody(request);
    const upload = this.state.uploads.get(attachmentId);
    if (upload === undefined) {
      sendEmpty(response, 404);
      return;
    }
    if (Number(request.headers['content-length']) !== upload.sizeBytes) {
      sendEmpty(response, 400);
      return;
    }
    if (upload.bytes !== null && !upload.bytes.equals(bytes)) {
      sendEmpty(response, 409);
      return;
    }
    upload.bytes = bytes;
    sendEmpty(response, 204);
  }
}
