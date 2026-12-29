import type { Clock, T3SessionService } from '@relay/agent-launch';
import { summarizeFailure } from '../discord/log';
import type { BridgeLog, RuntimeLogEvent } from '../logging';

type SessionLogEvent = Extract<RuntimeLogEvent, { event: `t3-session${string}` }>;

const CHECK_EVERY_MS = 60 * 60 * 1_000;
const REPEAT_AFTER_MS = 24 * 60 * 60 * 1_000;

export interface SessionWatchOptions {
  readonly sessions: Pick<T3SessionService, 'status'>;
  readonly clock: Clock;
  readonly log: BridgeLog;
  readonly checkEveryMs?: number;
}

interface Report {
  readonly state: string;
  readonly writtenAt: number;
}

const stateOf = (event: SessionLogEvent): string =>
  event.event === 't3-session' ? event.state : 'unreadable';

export class SessionWatch {
  private timer: NodeJS.Timeout | null = null;
  private last: Report | null = null;

  constructor(private readonly options: SessionWatchOptions) {}

  async start(): Promise<void> {
    this.stop();
    this.timer = setInterval(() => void this.check(), this.options.checkEveryMs ?? CHECK_EVERY_MS);
    this.timer.unref();
    await this.check();
  }

  stop(): void {
    if (this.timer === null) {
      return;
    }
    clearInterval(this.timer);
    this.timer = null;
  }

  private async check(): Promise<void> {
    const event = await this.read();
    const state = stateOf(event);
    const now = this.options.clock.now().getTime();
    if (!this.isDue(state, now)) {
      return;
    }
    this.last = { state, writtenAt: now };
    this.options.log.write(event);
  }

  private isDue(state: string, now: number): boolean {
    if (this.last?.state !== state) {
      return true;
    }
    return state !== 'active' && now - this.last.writtenAt >= REPEAT_AFTER_MS;
  }

  private async read(): Promise<SessionLogEvent> {
    try {
      const status = await this.options.sessions.status();
      const expiresAt = 'expiresAt' in status ? status.expiresAt : null;
      return { event: 't3-session', state: status.state, expiresAt };
    } catch (error) {
      return { event: 't3-session-unreadable', failure: summarizeFailure(error) };
    }
  }
}
