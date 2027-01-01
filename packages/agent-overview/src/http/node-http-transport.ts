import { type Agent, type IncomingMessage, request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { AgentSourceError } from '../core/agent-source-error';
import type { HttpCall, HttpReply, HttpTransport } from './http-transport';

export interface NodeHttpTransportOptions {
  readonly agent?: Agent;
  readonly timeoutMs?: number;
  readonly maxBytes?: number;
}

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_BYTES = 8 * 1024 * 1024;

const unreachable = (cause: unknown): AgentSourceError =>
  new AgentSourceError('offline', 'Služba je nedostupná.', { cause });

const tooLarge = (): AgentSourceError =>
  new AgentSourceError('offline', 'Služba poslala príliš veľkú odpoveď.');

const readBytes = async (response: IncomingMessage, maxBytes: number): Promise<Buffer> => {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of response as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > maxBytes) {
      throw tooLarge();
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
};

export class NodeHttpTransport implements HttpTransport {
  constructor(private readonly options: NodeHttpTransportOptions = {}) {}

  async send(call: HttpCall): Promise<HttpReply> {
    try {
      const response = await this.open(call);
      const bytes = await readBytes(response, this.options.maxBytes ?? DEFAULT_MAX_BYTES);
      return {
        status: response.statusCode ?? 0,
        headers: response.headers,
        text: bytes.toString('utf8'),
        bytes,
      };
    } catch (error) {
      if (error instanceof AgentSourceError) {
        throw error;
      }
      throw unreachable(error);
    }
  }

  private open(call: HttpCall): Promise<IncomingMessage> {
    const start = call.url.protocol === 'https:' ? httpsRequest : httpRequest;
    const timeout = AbortSignal.timeout(this.options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
    return new Promise((resolve, reject) => {
      const outgoing = start(
        call.url,
        {
          method: call.method,
          headers: {
            accept: 'application/json',
            ...(call.body === undefined
              ? {}
              : { 'content-length': String(Buffer.byteLength(call.body)) }),
            ...call.headers,
          },
          signal: AbortSignal.any([call.signal, timeout]),
          ...(this.options.agent === undefined ? {} : { agent: this.options.agent }),
        },
        resolve,
      );
      outgoing.once('error', reject);
      outgoing.end(call.body);
    });
  }
}
