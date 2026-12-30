import { z } from 'zod';
import { T3ClientError } from '../ports';
import { signInRequired } from './failures';
import type { RpcReply } from './mcp-wire';
import { readRpcReply } from './rpc-reader';

const PROTOCOL_VERSION = '2025-06-18';
const HANDSHAKE_TIMEOUT_MS = 10_000;
const INITIALIZE_ID = 0;

const InitializedSchema = z.object({ protocolVersion: z.literal(PROTOCOL_VERSION) });

interface HandshakeReply {
  response: Response;
  message: RpcReply | null;
}

interface OpenSession {
  token: string;
  id: Promise<string>;
}

export interface McpPost {
  token: string;
  body: unknown;
  timeoutMs: number;
  sessionId?: string;
}

export const postMcp = (url: URL, post: McpPost): Promise<Response> =>
  fetch(url, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(post.timeoutMs),
    headers: {
      accept: 'application/json, text/event-stream',
      authorization: `Bearer ${post.token}`,
      'content-type': 'application/json',
      ...(post.sessionId === undefined
        ? {}
        : { 'mcp-session-id': post.sessionId, 'mcp-protocol-version': PROTOCOL_VERSION }),
    },
    body: JSON.stringify(post.body),
  });

const unreachable = (message: string, cause?: unknown): T3ClientError =>
  new T3ClientError({ kind: 'unreachable' }, message, { cause });

export class McpSession {
  private open: OpenSession | null = null;

  constructor(
    private readonly url: URL,
    private readonly clientName: string,
  ) {}

  id(token: string): Promise<string> {
    if (this.open?.token === token) {
      return this.open.id;
    }
    const open: OpenSession = { token, id: this.handshake(token) };
    this.open = open;
    open.id.catch(() => {
      this.forget(open);
    });
    return open.id;
  }

  async renew(token: string, lostId: string): Promise<string> {
    const open = this.open;
    if (open !== null && (await open.id) === lostId) {
      this.forget(open);
    }
    return this.id(token);
  }

  private forget(open: OpenSession): void {
    if (this.open === open) {
      this.open = null;
    }
  }

  private async handshake(token: string): Promise<string> {
    const { response, message } = await this.post(token, {
      jsonrpc: '2.0',
      id: INITIALIZE_ID,
      method: 'initialize',
      params: {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: {},
        clientInfo: { name: this.clientName, version: '1' },
      },
    });
    const sessionId = response.headers.get('mcp-session-id');
    if (sessionId === null || !InitializedSchema.safeParse(message?.result).success) {
      throw new T3ClientError(
        { kind: 'protocol' },
        'T3 Code did not open a supported MCP session.',
      );
    }
    await this.post(token, { jsonrpc: '2.0', method: 'notifications/initialized' }, sessionId);
    return sessionId;
  }

  private async post(token: string, body: unknown, sessionId?: string): Promise<HandshakeReply> {
    const reply = await this.send(token, body, sessionId);
    const { response } = reply;
    if (response.status === 401) {
      throw signInRequired();
    }
    if (response.status >= 500) {
      throw unreachable(`T3 Code answered HTTP ${response.status} to the handshake.`);
    }
    if (!response.ok) {
      throw new T3ClientError(
        { kind: 'protocol' },
        `T3 Code refused the handshake with HTTP ${response.status}.`,
      );
    }
    return reply;
  }

  private async send(token: string, body: unknown, sessionId?: string): Promise<HandshakeReply> {
    try {
      const response = await postMcp(this.url, {
        token,
        body,
        timeoutMs: HANDSHAKE_TIMEOUT_MS,
        ...(sessionId === undefined ? {} : { sessionId }),
      });
      return { response, message: await readRpcReply(response, INITIALIZE_ID) };
    } catch (cause) {
      throw unreachable('T3 Code did not answer the handshake.', cause);
    }
  }
}
