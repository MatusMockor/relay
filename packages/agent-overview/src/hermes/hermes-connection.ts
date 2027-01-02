import { isSignInRequired } from '../core/agent-source-error';
import { hermesUrl } from './hermes-url';
import { HermesSocket } from './hermes-socket';
import type { HermesTickets } from './hermes-ticket-source';

const IDLE_MS = 90_000;
const MAX_AGE_MS = 10 * 60_000;

export interface HermesConnectionOptions {
  readonly baseUrl: string;
  readonly tickets: HermesTickets;
  readonly idleMs?: number;
  readonly maxAgeMs?: number;
}

const isUsable = (socket: HermesSocket | null): socket is HermesSocket => socket?.isOpen === true;

type Work<Value> = (socket: HermesSocket) => Promise<Value>;

export class HermesConnection {
  private lifetime = new AbortController();
  private kept: HermesSocket | null = null;
  private expiresAt = 0;
  private users = 0;
  private idle: NodeJS.Timeout | undefined;

  constructor(private readonly options: HermesConnectionOptions) {}

  async use<Value>(signal: AbortSignal, work: Work<Value>): Promise<Value> {
    try {
      await this.options.tickets.ensureSignedIn();
      return await this.connected(signal, work);
    } catch (error) {
      if (isSignInRequired(error)) {
        this.release();
      }
      throw error;
    }
  }
  release(): void {
    clearTimeout(this.idle);
    this.lifetime.abort();
    this.lifetime = new AbortController();
    this.kept = null;
  }

  private async connected<Value>(signal: AbortSignal, work: Work<Value>): Promise<Value> {
    clearTimeout(this.idle);
    if (this.users === 0 && this.kept !== null && performance.now() >= this.expiresAt) {
      this.release();
    }
    const { lifetime, kept } = this;
    if (isUsable(kept)) {
      try {
        return await this.run(kept, signal, work);
      } catch (error) {
        if (isUsable(kept) || signal.aborted || lifetime.signal.aborted) {
          throw error;
        }
      }
    }
    return this.run(await this.open(signal, lifetime.signal), signal, work);
  }

  private async open(signal: AbortSignal, lifetime: AbortSignal): Promise<HermesSocket> {
    const opening = AbortSignal.any([signal, lifetime]);
    const ticket = await this.options.tickets.take(opening);
    const socket = await HermesSocket.open(this.url(), ticket, opening, lifetime);
    if (isUsable(this.kept)) {
      socket.close();
      return this.kept;
    }
    this.kept = socket;
    this.expiresAt = performance.now() + (this.options.maxAgeMs ?? MAX_AGE_MS);
    return socket;
  }

  private async run<Value>(
    socket: HermesSocket,
    signal: AbortSignal,
    work: Work<Value>,
  ): Promise<Value> {
    const close = () => {
      socket.close();
    };
    this.users += 1;
    signal.addEventListener('abort', close, { once: true });
    if (signal.aborted) {
      close();
    }
    try {
      return await work(socket);
    } finally {
      this.users -= 1;
      signal.removeEventListener('abort', close);
      this.closeWhenIdle();
    }
  }

  private closeWhenIdle(): void {
    clearTimeout(this.idle);
    this.idle = setTimeout(() => {
      this.release();
    }, this.options.idleMs ?? IDLE_MS);
    this.idle.unref();
  }

  private url(): URL {
    const url = hermesUrl(this.options.baseUrl, '/api/ws');
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    return url;
  }
}
