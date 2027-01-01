import type { z } from 'zod';
import { AgentSourceError, ForbiddenCallError } from '../../core/agent-source-error';
import { parseJson, parseReply } from '../../http/parse-reply';
import {
  HermesGatewayDown,
  HermesLostReply,
  HermesRefusal,
  HermesUnsent,
} from './hermes-work-errors';
import { HermesReplyFrameSchema, incomingOf, type HermesIncoming } from './hermes-work-frames';
import { type HermesWorkMethod, isHermesWorkMethod } from './hermes-work-methods';

const PROTOCOL = 'hermes-gateway-v1';
const TICKET_PREFIX = 'hermes-gateway-ticket.';
const CALL_TIMEOUT_MS = 30_000;
const GATEWAY_UNAVAILABLE = 4513;

interface PendingCall {
  resolve(result: unknown): void;
  reject(error: Error): void;
}

export interface HermesCaller {
  call<Schema extends z.ZodType>(
    method: HermesWorkMethod,
    params: Readonly<Record<string, unknown>>,
    schema: Schema,
  ): Promise<z.output<Schema>>;
}

export class HermesWorkSocket implements HermesCaller {
  readonly closed: Promise<void>;
  private readonly pending = new Map<number, PendingCall>();
  private readonly release: () => void;
  private markClosed: () => void = () => undefined;
  private listener: (incoming: HermesIncoming) => void = () => undefined;
  private nextId = 1;
  private hasHeard = false;
  private isGatewayDown = false;

  private constructor(
    private readonly socket: WebSocket,
    private readonly timeoutMs: number,
    lifetime: AbortSignal,
  ) {
    this.closed = new Promise((resolve) => {
      this.markClosed = resolve;
    });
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
    socket.addEventListener('close', ({ code }) => {
      this.isGatewayDown ||= code === GATEWAY_UNAVAILABLE && !this.hasHeard;
      this.close();
    });
    socket.addEventListener('error', close);
  }

  static open(
    url: URL,
    ticket: string,
    signal: AbortSignal,
    lifetime: AbortSignal,
    timeoutMs = CALL_TIMEOUT_MS,
  ): Promise<HermesWorkSocket> {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(url, [PROTOCOL, `${TICKET_PREFIX}${ticket}`]);
      const deadline = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]);
      const fail = () => {
        deadline.removeEventListener('abort', abort);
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
          deadline.removeEventListener('abort', abort);
          resolve(new HermesWorkSocket(socket, timeoutMs, lifetime));
        },
        { once: true },
      );
      deadline.addEventListener('abort', abort, { once: true });
      if (deadline.aborted) {
        abort();
      }
    });
  }

  get isOpen(): boolean {
    return this.socket.readyState === WebSocket.OPEN;
  }

  closingError(): AgentSourceError {
    return this.isGatewayDown ? new HermesGatewayDown() : new HermesLostReply();
  }

  listen(listener: (incoming: HermesIncoming) => void): void {
    this.listener = listener;
  }

  async call<Schema extends z.ZodType>(
    method: HermesWorkMethod,
    params: Readonly<Record<string, unknown>>,
    schema: Schema,
  ): Promise<z.output<Schema>> {
    if (!isHermesWorkMethod(method)) {
      throw new ForbiddenCallError(`Hermes method ${String(method)}`);
    }
    return parseReply(await this.request(method, params), schema, 'Hermes');
  }

  close(): void {
    this.release();
    const calls = [...this.pending.values()];
    this.pending.clear();
    calls.forEach((call) => {
      call.reject(this.closingError());
    });
    this.socket.close();
    this.markClosed();
  }

  private request(
    method: HermesWorkMethod,
    params: Readonly<Record<string, unknown>>,
  ): Promise<unknown> {
    if (!this.isOpen) {
      return Promise.reject(this.isGatewayDown ? new HermesGatewayDown() : new HermesUnsent());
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
    this.hasHeard = true;
    const frame = typeof data === 'string' ? parseJson(data) : null;
    const reply = HermesReplyFrameSchema.safeParse(frame);
    if (reply.success) {
      this.settle(reply.data);
      return;
    }
    const incoming = incomingOf(frame);
    if (incoming !== null) {
      this.listener(incoming);
    }
  }

  private settle({ id, result, error }: z.output<typeof HermesReplyFrameSchema>): void {
    const call = this.pending.get(id);
    if (call === undefined) {
      return;
    }
    this.pending.delete(id);
    if (error !== null && error !== undefined) {
      call.reject(new HermesRefusal(error.data?.reason ?? null));
      return;
    }
    call.resolve(result);
  }
}
