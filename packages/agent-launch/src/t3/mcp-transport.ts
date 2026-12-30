import { type AccessTokenSource, T3ClientError } from '../ports';
import { neverConnected } from './connect-failure';
import { replyLost, signInRequired, toolFailure } from './failures';
import { McpSession, postMcp } from './mcp-session';
import { type RpcReply, ToolResultSchema, toolResultText, toolResultValue } from './mcp-wire';
import { readRpcReply } from './rpc-reader';

const REFUSED_BEFORE_RUNNING = new Set([-32700, -32600, -32601, -32602]);

interface ToolCall {
  name: string;
  arguments: Record<string, unknown>;
  timeoutMs: number;
}

interface HttpReply {
  status: number;
  message: RpcReply | null;
}

const isRefusal = (status: number): boolean => status >= 400 && status < 500 && status !== 408;

export class McpTransport {
  private readonly session: McpSession;
  private lastId = 0;

  constructor(
    private readonly url: URL,
    private readonly tokens: AccessTokenSource,
    clientName: string,
  ) {
    this.session = new McpSession(url, clientName);
  }

  async callTool(call: ToolCall): Promise<unknown> {
    const token = await this.tokens.accessToken();
    const sessionId = await this.session.id(token);
    const id = this.nextId();
    const reply = await this.send(call, token, sessionId, id);
    if (reply.status !== 404) {
      return this.read(reply);
    }
    const renewedId = await this.session.renew(token, sessionId);
    return this.read(await this.send(call, token, renewedId, id));
  }

  private nextId(): number {
    this.lastId += 1;
    return this.lastId;
  }

  private async send(
    call: ToolCall,
    token: string,
    sessionId: string,
    id: number,
  ): Promise<HttpReply> {
    try {
      const response = await postMcp(this.url, {
        token,
        sessionId,
        timeoutMs: call.timeoutMs,
        body: {
          jsonrpc: '2.0',
          id,
          method: 'tools/call',
          params: { name: call.name, arguments: call.arguments },
        },
      });
      return { status: response.status, message: await readRpcReply(response, id) };
    } catch (cause) {
      if (neverConnected(cause)) {
        throw new T3ClientError({ kind: 'unreachable' }, 'T3 Code is not reachable.', { cause });
      }
      throw replyLost('The connection to T3 Code dropped before its reply arrived.', cause);
    }
  }

  private read(reply: HttpReply): unknown {
    if (reply.status === 401) {
      throw signInRequired();
    }
    if (isRefusal(reply.status)) {
      throw new T3ClientError(
        { kind: 'protocol' },
        `T3 Code refused the call with HTTP ${reply.status}.`,
      );
    }
    if (reply.status !== 200 || reply.message === null) {
      throw replyLost(`T3 Code answered HTTP ${reply.status} without a readable result.`);
    }
    return this.toolValue(reply.message);
  }

  private toolValue(message: RpcReply): unknown {
    if (message.error !== undefined && REFUSED_BEFORE_RUNNING.has(message.error.code)) {
      throw new T3ClientError({ kind: 'protocol' }, message.error.message);
    }
    if (message.error !== undefined) {
      throw replyLost(message.error.message);
    }
    const result = ToolResultSchema.safeParse(message.result);
    if (!result.success) {
      throw replyLost('The reply from T3 Code has an unexpected shape.', result.error);
    }
    if (result.data.isError === true) {
      throw toolFailure(toolResultText(result.data));
    }
    return toolResultValue(result.data);
  }
}
