import type { z } from 'zod';
import { AgentSourceError, ForbiddenCallError } from '../core/agent-source-error';
import { parseJson, parseReply } from '../http/parse-reply';
import { HermesFrameSchema } from './hermes-schemas';

const PROTOCOL = 'hermes-gateway-v1';
const TICKET_PREFIX = 'hermes-gateway-ticket.';
const CALL_TIMEOUT_MS = 10_000;
const READ_METHODS = [
  'profiles.list',
  'session.active_list',
  'session.list',
  'session.events.since',
] as const;

export type HermesReadMethod = (typeof READ_METHODS)[number];

interface PendingCall {
  resolve(result: unknown): void;
  reject(error: Error): void;
}

const isReadMethod = (method: string): method is HermesReadMethod =>
  READ_METHODS.some((readMethod) => readMethod === method);

const disconnected = (): AgentSourceError =>
  new AgentSourceError('offline', 'Spojenie s Hermes sa prerušilo.');

export class HermesSocket {
  private readonly pending = new Map<number, PendingCall>();
  private readonly release: () => void;
  private nextId = 1;

  private constructor(
    private readonly socket: WebSocket,
    private readonly timeoutMs: number,
    lifetime: AbortSignal,
  ) {
    const close = () => {
      this.close();
    };
    lifetime.addEventListener('abort', close, { once: true });
    this.release = () => {
      lifetime.removeEventListener('abort', close);
    };
    socket.addEventListener('message', (event: MessageEvent<unknown>) => {
      this.receive(event.data);
    });
    socket.addEventListener('close', close);
    socket.addEventListener('error', close);
  }

  static open(
    url: URL,
    ticket: string,
    signal: AbortSignal,
    lifetime: AbortSignal = signal,
    timeoutMs = CALL_TIMEOUT_MS,
  ): Promise<HermesSocket> {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(url, [PROTOCOL, `${TICKET_PREFIX}${ticket}`]);
      const fail = () => {
        signal.removeEventListener('abort', abort);
        reject(new AgentSourceError('offline', 'Hermes neprijal spojenie.'));
      };
      const abort = () => {
        socket.close();
        fail();
      };
      socket.addEventListener('error', fail, { once: true });
      socket.addEventListener('close', fail, { once: true });
      socket.addEventListener(
        'open',
        () => {
          signal.removeEventListener('abort', abort);
          resolve(new HermesSocket(socket, timeoutMs, lifetime));
        },
        { once: true },
      );
      signal.addEventListener('abort', abort, { once: true });
      if (signal.aborted) {
        abort();
      }
    });
  }

  get isOpen(): boolean {
    return this.socket.readyState === WebSocket.OPEN;
  }

  async call<Schema extends z.ZodType>(
    method: HermesReadMethod,
    params: Readonly<Record<string, unknown>>,
    schema: Schema,
  ): Promise<z.output<Schema>> {
    if (!isReadMethod(method)) {
      throw new ForbiddenCallError(`Hermes method ${String(method)}`);
    }
    return parseReply(await this.request(method, params), schema, 'Hermes');
  }

  close(): void {
    this.release();
    const calls = [...this.pending.values()];
    this.pending.clear();
    calls.forEach((call) => {
      call.reject(disconnected());
    });
    this.socket.close();
  }

  private request(
    method: HermesReadMethod,
    params: Readonly<Record<string, unknown>>,
  ): Promise<unknown> {
    if (!this.isOpen) {
      return Promise.reject(disconnected());
    }
    const id = this.nextId;
    this.nextId += 1;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.close();
      }, this.timeoutMs);
      this.pending.set(id, {
        resolve: (result) => {
          clearTimeout(timer);
          resolve(result);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      });
      this.socket.send(JSON.stringify({ jsonrpc: '2.0', id, method, params }));
    });
  }

  private receive(data: unknown): void {
    const frame = HermesFrameSchema.safeParse(typeof data === 'string' ? parseJson(data) : null);
    if (!frame.success || typeof frame.data.id !== 'number') {
      return;
    }
    const call = this.pending.get(frame.data.id);
    if (call === undefined) {
      return;
    }
    this.pending.delete(frame.data.id);
    if (frame.data.error !== null && frame.data.error !== undefined) {
      call.reject(new AgentSourceError('offline', 'Hermes odmietol požiadavku na čítanie.'));
      return;
    }
    call.resolve(frame.data.result);
  }
}
