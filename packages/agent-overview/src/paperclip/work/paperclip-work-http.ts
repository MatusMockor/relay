import type { z } from 'zod';
import { AgentSourceError } from '../../core/agent-source-error';
import { AllowlistTransport } from '../../http/allowlist-transport';
import type { HttpCall, HttpReply, HttpTransport } from '../../http/http-transport';
import { parseJson, parseReply } from '../../http/parse-reply';
import { LostAnswerError } from './lost-answer-error';
import { readFailure, writeFailure } from './paperclip-work-refusal';
import { PAPERCLIP_WORK_ROUTES } from './paperclip-work-routes';
import type { ReplyCache } from './reply-cache';

const READ_TIMEOUT_MS = 20_000;
const SERVICE = 'Paperclip';

export interface PaperclipBody {
  readonly type: string;
  readonly content: string | Uint8Array;
}

export interface PaperclipWrite {
  readonly method: 'POST' | 'PATCH';
  readonly path: string;
  readonly body: PaperclipBody;
}

export const jsonBody = (value: unknown): PaperclipBody => ({
  type: 'application/json',
  content: JSON.stringify(value),
});

export class PaperclipWorkHttp {
  private readonly transport: HttpTransport;

  constructor(
    inner: HttpTransport,
    private readonly origin: string,
  ) {
    this.transport = new AllowlistTransport(inner, origin, PAPERCLIP_WORK_ROUTES);
  }

  async read<Schema extends z.ZodType>(
    path: string,
    schema: Schema,
    signal: AbortSignal,
    cache?: ReplyCache,
  ): Promise<z.output<Schema>> {
    const known = cache?.get(path);
    const reply = await this.get(
      path,
      AbortSignal.any([signal, AbortSignal.timeout(READ_TIMEOUT_MS)]),
      known === undefined ? {} : { 'if-none-match': known.etag },
    );
    if (reply.status === 304 && known !== undefined) {
      return parseReply(known.payload, schema, SERVICE);
    }
    if (reply.status !== 200) {
      throw readFailure(reply);
    }
    const payload = parseJson(reply.text);
    cache?.set(path, reply.headers.etag, payload);
    return parseReply(payload, schema, SERVICE);
  }

  async download(path: string, signal: AbortSignal): Promise<Uint8Array> {
    const reply = await this.get(path, signal, { accept: '*/*' });
    if (reply.status !== 200) {
      throw readFailure(reply);
    }
    return reply.bytes;
  }

  async write<Schema extends z.ZodType>(
    { method, path, body }: PaperclipWrite,
    schema: Schema,
    signal: AbortSignal,
  ): Promise<z.output<Schema>> {
    const reply = await this.deliver({
      method,
      url: new URL(path, this.origin),
      headers: { 'content-type': body.type },
      body: body.content,
      signal,
    });
    if (reply.status >= 500) {
      throw new LostAnswerError();
    }
    if (reply.status < 200 || reply.status >= 300) {
      throw writeFailure(reply);
    }
    const parsed = schema.safeParse(parseJson(reply.text));
    if (!parsed.success) {
      throw new LostAnswerError(parsed.error);
    }
    return parsed.data;
  }

  private get(
    path: string,
    signal: AbortSignal,
    headers: Readonly<Record<string, string>>,
  ): Promise<HttpReply> {
    return this.transport.send({
      method: 'GET',
      url: new URL(path, this.origin),
      headers,
      signal,
    });
  }

  private async deliver(call: HttpCall): Promise<HttpReply> {
    try {
      return await this.transport.send(call);
    } catch (error) {
      if (error instanceof AgentSourceError) {
        throw new LostAnswerError(error);
      }
      throw error;
    }
  }
}
