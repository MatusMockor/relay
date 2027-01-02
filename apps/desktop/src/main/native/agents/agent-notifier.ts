import type { Logger } from '@relay/engine';
import type { EventHub, TimerHandle, Timers } from '@relay/local-runtime';
import {
  type AgentNotifications,
  type AgentOverviewEvent,
  type AgentRun,
  type AgentRunState,
  type AgentSourceKind,
  type DeviceSettings,
  isSourceVisible,
} from '@relay/shared/domain';
import type { NotificationPresenter } from '../new-mail-notifier';
import { agentNotification } from './agent-notification-copy';
import { joinedNews } from './new-events';
import { RunNews } from './run-news';
import { workIdentityOf } from './work-reading';

export const JOIN_MS = 3_000;

export type AgentNotificationSettings = Pick<
  DeviceSettings,
  'agentNotifications' | 'hiddenSources'
>;

export interface AgentNotifierDeps {
  readonly changes: EventHub<AgentOverviewEvent>;
  readonly settings: () => Promise<AgentNotificationSettings>;
  readonly isRead: (run: AgentRun) => boolean;
  readonly presenter: NotificationPresenter;
  readonly withdraw: (source: AgentSourceKind) => void;
  readonly timers: Timers;
  readonly logger: Logger;
}

const SWITCH: Readonly<Record<AgentRunState, keyof Omit<AgentNotifications, 'muted'> | null>> = {
  needsMe: 'waiting',
  failed: 'failed',
  done: 'done',
  working: null,
};

const isWanted = (settings: AgentNotificationSettings, { source, state }: AgentRun): boolean => {
  const { agentNotifications } = settings;
  const name = SWITCH[state];
  return (
    name !== null &&
    agentNotifications[name] &&
    !agentNotifications.muted.includes(source) &&
    isSourceVisible(settings, source)
  );
};

export class AgentNotifier {
  private readonly news = new RunNews();
  private readonly pending = new Map<string, AgentRun>();
  private unsubscribe: (() => void) | null = null;
  private timer: TimerHandle | null = null;

  constructor(private readonly deps: AgentNotifierDeps) {}

  start(): void {
    this.unsubscribe ??= this.deps.changes.subscribe((event) => {
      this.receive(event);
    });
  }

  stop(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.timer?.cancel();
    this.timer = null;
    this.pending.clear();
    this.news.clear();
  }

  private receive(event: AgentOverviewEvent): void {
    if (event.type === 'source.removed') {
      this.forget(event.source);
      return;
    }
    if (event.type !== 'source.changed') {
      return;
    }
    const news = this.news.take(event.snapshot);
    news.forEach((run) => {
      const identity = workIdentityOf(run);
      this.pending.set(identity, joinedNews(this.pending.get(identity), run));
    });
    if (news.length > 0) {
      this.schedule();
    }
  }

  private forget(source: AgentSourceKind): void {
    this.news.forget(source);
    this.deps.withdraw(source);
    [...this.pending]
      .filter(([, run]) => run.source === source)
      .forEach(([identity]) => {
        this.pending.delete(identity);
      });
  }

  private schedule(): void {
    this.timer ??= this.deps.timers.after(JOIN_MS, () => {
      this.timer = null;
      this.show().catch((error: unknown) => {
        this.deps.logger.warn('Failed to show a notification about agents', { error });
      });
    });
  }

  private async show(): Promise<void> {
    const settings = await this.deps.settings();
    if (this.unsubscribe === null) {
      return;
    }
    const waiting = [...this.pending.values()];
    this.pending.clear();
    waiting
      .filter((run) => !this.news.isStill(run))
      .forEach((run) => {
        this.news.unhear(run);
      });
    const [first, ...others] = waiting.filter(
      (run) => this.news.isStill(run) && isWanted(settings, run) && !this.deps.isRead(run),
    );
    if (first !== undefined) {
      this.deps.presenter.show(agentNotification(first, others));
    }
  }
}
