import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import { FakeInvalidArguments, FakeToolFailure } from './failure';
import { readBody, sendEmpty, sendJson } from './http';
import type { FakeFault, FakeSession, FakeThread } from './model';
import type { FakeT3State } from './state';
import type { FakeT3Tools } from './tools';

const PROTOCOL_VERSION = '2025-06-18';

const RpcSchema = z.object({
  jsonrpc: z.literal('2.0'),
  id: z.union([z.number(), z.string()]).optional(),
  method: z.string(),
  params: z.record(z.string(), z.unknown()).optional(),
});
type Rpc = z.infer<typeof RpcSchema>;

const CallSchema = z.object({
  name: z.string(),
  arguments: z.record(z.string(), z.unknown()).default({}),
});

export class FakeT3Mcp {
  constructor(
    private readonly state: FakeT3State,
    private readonly tools: FakeT3Tools,
    private readonly origin: () => string,
  ) {}

  async handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const body = (await readBody(request)).toString('utf8');
    if (request.headers.origin !== undefined) {
      sendEmpty(response, 403);
      return;
    }
    const session = this.authenticate(request);
    if (session === null) {
      this.refuseCredential(response);
      return;
    }
    if (request.method !== 'POST') {
      sendEmpty(response, 405);
      return;
    }
    const rpc = RpcSchema.parse(JSON.parse(body));
    if (rpc.method === 'initialize') {
      this.initialize(rpc, session, response);
      return;
    }
    const mcpSession = String(request.headers['mcp-session-id']);
    if (this.state.mcpSessions.get(mcpSession) !== session.token) {
      sendEmpty(response, 404);
      return;
    }
    if (request.headers['mcp-protocol-version'] !== PROTOCOL_VERSION) {
      sendEmpty(response, 400);
      return;
    }
    if (rpc.method === 'notifications/initialized') {
      sendEmpty(response, 202);
      return;
    }
    if (rpc.method !== 'tools/call') {
      this.replyError(response, rpc, -32601, 'Method not found');
      return;
    }
    await this.callTool(rpc, session, response);
  }

  private authenticate(request: IncomingMessage): FakeSession | null {
    const token = request.headers.authorization?.replace(/^Bearer /, '') ?? '';
    const session = this.state.sessions.get(token);
    if (session === undefined || session.expiresAt <= Date.now()) {
      return null;
    }
    return session;
  }

  private refuseCredential(response: ServerResponse): void {
    const metadata = `${this.origin()}/.well-known/oauth-protected-resource/mcp`;
    sendJson(
      response,
      401,
      {
        error: 'invalid_mcp_credential',
        message: 'A valid T3 Code MCP credential is required.',
      },
      { 'www-authenticate': `Bearer resource_metadata="${metadata}"` },
    );
  }

  private initialize(rpc: Rpc, session: FakeSession, response: ServerResponse): void {
    const mcpSession = randomUUID();
    this.state.mcpSessions.set(mcpSession, session.token);
    response.setHeader('mcp-session-id', mcpSession);
    this.reply(response, rpc, {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: { tools: {} },
      serverInfo: { name: 'fake-t3', version: '0' },
    });
  }

  private async callTool(rpc: Rpc, session: FakeSession, response: ServerResponse): Promise<void> {
    const call = CallSchema.parse(rpc.params);
    this.state.calls.push({ tool: call.name, arguments: call.arguments });
    const fault = this.state.takeFault(call.name);
    if (fault !== null && (await this.failBefore(fault, rpc, response))) {
      return;
    }
    const known = new Set<FakeThread>(this.state.threads);
    const result = await this.run(call, session);
    const launched = this.state.threads.filter((thread) => !known.has(thread));
    if (fault !== null && this.failAfter(fault, launched, response)) {
      return;
    }
    if (result instanceof FakeInvalidArguments) {
      this.replyError(response, rpc, -32602, result.message);
      return;
    }
    if (result instanceof FakeToolFailure) {
      this.replyFailure(response, rpc, result);
      return;
    }
    this.reply(response, rpc, {
      content: [{ type: 'text', text: JSON.stringify(result) }],
      structuredContent: result,
    });
  }

  private async run(call: z.infer<typeof CallSchema>, session: FakeSession): Promise<unknown> {
    try {
      return await this.tools.call(call.name, call.arguments, session);
    } catch (error) {
      return error;
    }
  }

  private async failBefore(fault: FakeFault, rpc: Rpc, response: ServerResponse): Promise<boolean> {
    if (fault.type === 'drop-before-run') {
      response.destroy();
      return true;
    }
    if (fault.type === 'http-status' && !fault.run) {
      sendEmpty(response, fault.status);
      return true;
    }
    if (fault.type === 'tool-error') {
      this.replyFailure(response, rpc, new FakeToolFailure(fault.code, fault.message));
      return true;
    }
    if (fault.type === 'rpc-error') {
      this.replyError(response, rpc, fault.code, fault.message);
      return true;
    }
    if (fault.type === 'delay') {
      await delay(fault.milliseconds);
    }
    return false;
  }

  private failAfter(fault: FakeFault, launched: FakeThread[], response: ServerResponse): boolean {
    if (fault.type === 'drop-after-run') {
      for (const thread of launched) {
        thread.hiddenLookups = fault.hiddenLookups ?? 0;
      }
      response.destroy();
      return true;
    }
    if (fault.type === 'http-status') {
      sendEmpty(response, fault.status);
      return true;
    }
    if (fault.type === 'garbled-reply') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end('{"jsonrpc":"2.0"');
      return true;
    }
    return false;
  }

  private replyFailure(response: ServerResponse, rpc: Rpc, failure: FakeToolFailure): void {
    const text = JSON.stringify({
      _tag: 'OrchestratorMcpFailure',
      code: failure.code,
      message: failure.message,
    });
    this.reply(response, rpc, { content: [{ type: 'text', text }], isError: true });
  }

  private replyError(response: ServerResponse, rpc: Rpc, code: number, message: string): void {
    this.send(response, { jsonrpc: '2.0', id: rpc.id, error: { code, message } });
  }

  private reply(response: ServerResponse, rpc: Rpc, result: unknown): void {
    this.send(response, { jsonrpc: '2.0', id: rpc.id, result });
  }

  private send(response: ServerResponse, message: unknown): void {
    if (this.state.replyAs === 'json') {
      sendJson(response, 200, message);
      return;
    }
    const progress = { jsonrpc: '2.0', method: 'notifications/message', params: {} };
    response.writeHead(200, { 'content-type': 'text/event-stream' });
    response.write(`event: message\ndata: ${JSON.stringify(progress)}\n\n`);
    response.end(`event: message\ndata: ${JSON.stringify(message)}\n\n`);
  }
}
