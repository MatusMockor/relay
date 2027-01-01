import { createHash } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { parseJsonOrNull, sendJson } from '@relay/config/test-infra';
import { decisionRoutes } from './board-decisions';
import { issueWriteRoutes } from './board-issue-writes';
import { readRoutes } from './board-reads';
import type { BoardReply, BoardRoute } from './board-types';
import { uploadRoutes } from './board-uploads';
import type { PaperclipBoard } from './paperclip-board';

export interface LostAnswer {
  readonly method: string;
  readonly path: RegExp;
  readonly isProcessed: boolean;
  readonly skip?: number;
  readonly meanwhile?: () => void;
}

export class BoardServer {
  readonly bodies: { readonly call: string; readonly json: unknown }[] = [];
  private readonly routes: readonly BoardRoute[];
  private readonly lost: LostAnswer[] = [];

  constructor(board: PaperclipBoard) {
    this.routes = [
      ...readRoutes(board),
      ...issueWriteRoutes(board),
      ...decisionRoutes(board),
      ...uploadRoutes(board),
    ];
  }

  loseNext(answer: LostAnswer): void {
    this.lost.push(answer);
  }

  async serve(
    request: IncomingMessage,
    url: URL,
    bytes: Buffer,
    response: ServerResponse,
  ): Promise<boolean> {
    const method = request.method ?? '';
    const route = this.routes.find(
      (item) => item.method === method && item.path.test(url.pathname),
    );
    if (route === undefined) {
      return false;
    }
    const lost = this.takeLost(method, url.pathname);
    lost?.meanwhile?.();
    if (lost?.isProcessed === false) {
      response.destroy();
      return true;
    }
    const json = parseJsonOrNull(bytes.toString('utf8'));
    if (method !== 'GET') {
      this.bodies.push({ call: `${method} ${url.pathname}`, json });
    }
    const reply = await route.handle({
      params: url.searchParams,
      json,
      bytes,
      contentType: request.headers['content-type'] ?? '',
      ids: route.path.exec(url.pathname)?.slice(1) ?? [],
    });
    if (lost !== null) {
      response.destroy();
      return true;
    }
    this.send(request, response, reply);
    return true;
  }

  private takeLost(method: string, path: string): LostAnswer | null {
    const index = this.lost.findIndex((item) => item.method === method && item.path.test(path));
    const [found] = index === -1 ? [] : this.lost.splice(index, 1);
    if (found === undefined || !found.skip) {
      return found ?? null;
    }
    this.lost.splice(index, 0, { ...found, skip: found.skip - 1 });
    return null;
  }

  private send(
    request: IncomingMessage,
    response: ServerResponse,
    { status, body, file }: BoardReply,
  ): void {
    if (file !== undefined) {
      response.writeHead(200, {
        'content-type': file.contentType,
        'content-length': file.byteSize,
      });
      response.end(file.bytes);
      return;
    }
    const isCached =
      request.method === 'GET' && /^\/api\/issues\/(?!.*runs$)/.test(request.url ?? '');
    if (!isCached || status !== 200) {
      sendJson(response, status, body);
      return;
    }
    const etag = `"${createHash('sha256').update(JSON.stringify(body)).digest('base64url')}"`;
    if (request.headers['if-none-match'] === etag) {
      response.writeHead(304, { etag });
      response.end();
      return;
    }
    sendJson(response, status, body, { etag });
  }
}
