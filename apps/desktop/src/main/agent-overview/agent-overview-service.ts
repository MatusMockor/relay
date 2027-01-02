import type { AgentSource, AgentSourceCollector } from '@relay/agent-overview';
import type { Logger } from '@relay/engine';
import { type DeviceSettingsStore, EventHub, type Timers } from '@relay/local-runtime';
import {
  type AgentOverview,
  type AgentOverviewEvent,
  type AgentSourceKind,
  type DeviceSettings,
  visibleAgentSources,
} from '@relay/shared/domain';
import { AgentSourcePoller } from './agent-source-poller';

export const VISIBLE_REFRESH_MS = 15_000;
export const BACKGROUND_REFRESH_MS = 5 * 60_000;

export interface AgentOverviewServiceDeps {
  readonly deviceSettings: Pick<DeviceSettingsStore, 'get' | 'onChange'>;
  readonly loadSources: () => Promise<readonly AgentSource[]>;
  readonly collector: AgentSourceCollector;
  readonly timers: Timers;
  readonly now: () => Date;
  readonly logger: Logger;
}

export class AgentOverviewService {
  readonly changes = new EventHub<AgentOverviewEvent>();
  private pollers: readonly AgentSourcePoller[] = [];
  private transition: Promise<void> = Promise.resolve();
  private stopListening: (() => void) | null = null;
  private visible: readonly AgentSourceKind[] = [];
  private views = 0;

  constructor(private readonly deps: AgentOverviewServiceDeps) {}

  async start(): Promise<void> {
    this.stopListening = this.deps.deviceSettings.onChange((settings) => {
      this.follow(settings);
    });
    this.follow(await this.deps.deviceSettings.get());
    await this.transition;
  }

  async stop(): Promise<void> {
    this.stopListening?.();
    await this.enqueue(() => {
      this.visible = [];
      return this.sync();
    });
  }

  async snapshot(): Promise<AgentOverview> {
    await this.transition;
    return this.latest();
  }

  async refresh(): Promise<AgentOverview> {
    await this.transition;
    await Promise.all(this.pollers.map((poller) => poller.refresh()));
    return this.latest();
  }

  async refreshSource(source: AgentSourceKind): Promise<void> {
    await this.transition;
    await this.pollers.find(({ kind }) => kind === source)?.refreshAgain();
  }

  refuseSignIn(source: AgentSourceKind): void {
    this.pollers.find(({ kind }) => kind === source)?.refuseSignIn();
  }

  latest(): AgentOverview {
    return this.pollers.map((poller) => poller.snapshot()).filter((snapshot) => snapshot !== null);
  }

  reload(source: AgentSourceKind): Promise<void> {
    return this.enqueue(() => {
      this.drop(({ kind }) => kind === source);
      return this.sync();
    });
  }

  show(): () => void {
    this.views += 1;
    if (this.views === 1) {
      this.pollers.forEach((poller) => {
        void poller.refresh();
      });
    }
    let isOpen = true;
    return () => {
      if (!isOpen) {
        return;
      }
      isOpen = false;
      this.views -= 1;
      this.pollers.forEach((poller) => {
        poller.reschedule();
      });
    };
  }

  private follow(settings: DeviceSettings): void {
    const visible = visibleAgentSources(settings);
    void this.enqueue(() => {
      this.visible = visible;
      return this.sync();
    });
  }

  private async sync(): Promise<void> {
    const { visible } = this;
    this.drop(({ kind }) => !visible.includes(kind));
    const missing = visible.filter((kind) => !this.pollers.some((poller) => poller.kind === kind));
    if (missing.length === 0) {
      return;
    }
    const sources = await this.deps.loadSources();
    const added = sources
      .filter(({ kind }) => missing.includes(kind))
      .map((source) => this.pollerOf(source));
    this.pollers = [...this.pollers, ...added].sort(
      (left, right) => visible.indexOf(left.kind) - visible.indexOf(right.kind),
    );
    added.forEach((poller) => {
      void poller.refresh();
    });
  }

  private drop(isDropped: (poller: AgentSourcePoller) => boolean): void {
    const dropped = this.pollers.filter(isDropped);
    this.pollers = this.pollers.filter((poller) => !dropped.includes(poller));
    dropped.forEach((poller) => {
      poller.stop();
      this.changes.publish({ type: 'source.removed', source: poller.kind });
    });
  }

  private pollerOf(source: AgentSource): AgentSourcePoller {
    return new AgentSourcePoller({
      source,
      collector: this.deps.collector,
      timers: this.deps.timers,
      now: this.deps.now,
      intervalMs: () => (this.views > 0 ? VISIBLE_REFRESH_MS : BACKGROUND_REFRESH_MS),
      publish: (snapshot) => {
        this.changes.publish({ type: 'source.changed', snapshot });
      },
    });
  }

  private enqueue(work: () => Promise<void>): Promise<void> {
    this.transition = this.transition.then(work).catch((error: unknown) => {
      this.deps.logger.error('Agent overview could not change its state', { error });
    });
    return this.transition;
  }
}
