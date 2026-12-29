import type { z } from 'zod';
import { AgentSourceError, ForbiddenCallError } from '../core/agent-source-error';
import type { HttpReply, HttpTransport } from '../http/http-transport';
import { parseJson, parseReply } from '../http/parse-reply';
import { T3FailureSchema, type T3RpcReply, T3RpcReplySchema } from './t3-schemas';

const PROTOCOL_VERSION = '2025-06-18';
const SERVICE = 'T3 Code';
const READ_TOOLS = ['t3_environment_links', 't3_project_list', 't3_thread_list'] as const;

export type T3ReadTool = (typeof READ_TOOLS)[number];

export interface T3McpClientOptions {
  readonly transport: HttpTransport;
  readonly mcpUrl: string;
  readonly accessToken: string;
}

const SIGN_IN_AGAIN = 'Prihlásenie do T3 Code už neplatí. Prihlás sa znova v nastaveniach.';

const isReadTool = (name: string): name is T3ReadTool =>
  READ_TOOLS.some((readTool) => readTool === name);

const eventData = (text: string): string =>
  text
    .split(/\r?\n/)
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice('data:'.length).trim())
    .join('');

const payloadOf = (reply: HttpReply): unknown => {
  const isStream = reply.headers['content-type']?.includes('text/event-stream') === true;
  return parseJson(isStream ? eventData(reply.text) : reply.text);
};

const contentOf = (result: NonNullable<T3RpcReply['result']>): unknown =>
  result.structuredContent ?? parseJson(result.content?.[0]?.text ?? '');

export class T3McpClient {
  private session: Promise<string> | null = null;
  private nextId = 1;

  constructor(private readonly options: T3McpClientOptions) {}

  async call<Schema extends z.ZodType>(
    tool: T3ReadTool,
    input: Readonly<Record<string, unknown>>,
    schema: Schema,
    signal: AbortSignal,
  ): Promise<z.output<Schema>> {
    if (!isReadTool(tool)) {
      throw new ForbiddenCallError(`T3 Code tool ${String(tool)}`);
    }
    const reply = parseReply(
      payloadOf(await this.send(tool, input, signal)),
      T3RpcReplySchema,
      SERVICE,
    );
    if (reply.result === null || reply.result === undefined) {
      throw new AgentSourceError('offline', 'T3 Code odmietol požiadavku na čítanie.');
    }
    if (reply.result.isError === true) {
      throw this.refused(contentOf(reply.result));
    }
    return parseReply(contentOf(reply.result), schema, SERVICE);
  }

  private async send(
    tool: T3ReadTool,
    input: Readonly<Record<string, unknown>>,
    signal: AbortSignal,
  ): Promise<HttpReply> {
    const body = { method: 'tools/call', params: { name: tool, arguments: input } };
    const session = this.openSession(signal);
    const reply = await this.post(body, signal, await session);
    if (reply.status !== 404) {
      return this.accepted(reply);
    }
    if (this.session === session) {
      this.session = null;
    }
    return this.accepted(await this.post(body, signal, await this.openSession(signal)));
  }

  private openSession(signal: AbortSignal): Promise<string> {
    if (this.session !== null) {
      return this.session;
    }
    const session = this.initialize(signal);
    this.session = session;
    session.catch(() => {
      if (this.session === session) {
        this.session = null;
      }
    });
    return session;
  }

  private async initialize(signal: AbortSignal): Promise<string> {
    const reply = this.accepted(
      await this.post(
        {
          method: 'initialize',
          params: {
            protocolVersion: PROTOCOL_VERSION,
            capabilities: {},
            clientInfo: { name: 'relay', version: '1' },
          },
        },
        signal,
      ),
    );
    const session = reply.headers['mcp-session-id'];
    if (typeof session !== 'string') {
      throw new AgentSourceError('offline', 'T3 Code neotvoril spojenie na čítanie.');
    }
    await this.post({ method: 'notifications/initialized' }, signal, session);
    return session;
  }

  private post(
    message: { readonly method: string; readonly params?: unknown },
    signal: AbortSignal,
    session?: string,
  ): Promise<HttpReply> {
    const isNotification = message.method.startsWith('notifications/');
    const id = isNotification ? {} : { id: this.nextId++ };
    return this.options.transport.send({
      method: 'POST',
      url: new URL(this.options.mcpUrl),
      headers: {
        accept: 'application/json, text/event-stream',
        'content-type': 'application/json',
        authorization: `Bearer ${this.options.accessToken}`,
        ...(session === undefined
          ? {}
          : { 'mcp-session-id': session, 'mcp-protocol-version': PROTOCOL_VERSION }),
      },
      body: JSON.stringify({ jsonrpc: '2.0', ...id, ...message }),
      signal,
    });
  }

  private accepted(reply: HttpReply): HttpReply {
    if (reply.status === 401) {
      throw new AgentSourceError('signInRequired', SIGN_IN_AGAIN);
    }
    if (reply.status !== 200) {
      throw new AgentSourceError('offline', `T3 Code odpovedal chybou ${String(reply.status)}.`);
    }
    return reply;
  }

  private refused(content: unknown): AgentSourceError {
    const failure = T3FailureSchema.safeParse(content);
    if (failure.success && failure.data.code === 'capability_denied') {
      return new AgentSourceError('signInRequired', 'T3 Code nepovolil čítanie. Prihlás sa znova.');
    }
    return new AgentSourceError('offline', 'T3 Code nedokázal vrátiť prehľad.');
  }
}
