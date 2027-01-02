import type { IncomingMessage, ServerResponse } from 'node:http';
import { sendJson, startStubServer, type StubServer } from '@relay/config/test-infra';
import { type DeskReply, type DeskRequest, type DeskRoute, refused } from './desk-reply';
import { DeskState } from './desk-state';
import { paperclipReads } from './paperclip-reads';
import { paperclipWrites } from './paperclip-writes';

export interface DeskWrite {
  readonly method: string;
  readonly path: string;
  readonly raw: string;
}

const requestOf = (incoming: IncomingMessage, raw: string): DeskRequest => {
  const url = new URL(incoming.url ?? '', 'http://127.0.0.1');
  return {
    method: incoming.method ?? 'GET',
    path: url.pathname,
    params: url.searchParams,
    contentType: incoming.headers['content-type'] ?? '',
    raw,
  };
};

export class PaperclipDesk extends DeskState {
  readonly requests: string[] = [];
  readonly writes: DeskWrite[] = [];
  status = 200;
  lostWrites: 'none' | 'undone' | 'done' | 'allButFiles' = 'none';
  writeDelayMs = 0;
  readDelayMs = 0;
  private server: StubServer | null = null;
  private readonly routes: readonly DeskRoute[] = [
    ...paperclipReads(this),
    ...paperclipWrites(this),
  ];

  async start(): Promise<this> {
    this.server = await startStubServer((incoming, raw, response) => {
      this.serve(requestOf(incoming, raw), response);
    });
    return this;
  }

  get url(): string {
    return this.server?.url ?? '';
  }

  recover(): void {
    this.lostWrites = 'none';
    this.readDelayMs = 0;
    this.status = 200;
  }

  async stop(): Promise<void> {
    await this.server?.close();
  }

  private serve(request: DeskRequest, response: ServerResponse): void {
    const { method, path, raw } = request;
    this.requests.push(`${method} ${path}`);
    if (method !== 'GET') {
      this.writes.push({ method, path, raw });
    }
    if (this.status !== 200) {
      sendJson(response, this.status, { error: 'refused' });
      return;
    }
    if (method !== 'GET' && this.loses(path)) {
      response.destroy();
      return;
    }
    const { status, body } = this.answer(request);
    if (method === 'GET') {
      setTimeout(() => {
        sendJson(response, status, body);
      }, this.readDelayMs);
      return;
    }
    if (this.lostWrites === 'done') {
      this.status = 503;
      response.destroy();
      return;
    }
    setTimeout(() => {
      sendJson(response, status, body);
    }, this.writeDelayMs);
  }

  private loses(path: string): boolean {
    const isFile = path.endsWith('/attachments');
    return this.lostWrites === 'undone' || (this.lostWrites === 'allButFiles' && !isFile);
  }

  private answer(request: DeskRequest): DeskReply {
    for (const route of this.routes) {
      const match = route.method === request.method ? route.path.exec(request.path) : null;
      if (match !== null) {
        return route.answer(request, match.slice(1).map(decodeURIComponent));
      }
    }
    return refused(404, 'API route not found');
  }
}
