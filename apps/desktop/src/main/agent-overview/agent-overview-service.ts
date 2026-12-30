import { isDeepStrictEqual } from 'node:util';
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
      this.clear();
      return Promise.resolve();
    });
  }

  async snapshot(): Promise<AgentOverview> {
    await this.transition;
    return this.latest();
  }

  async refresh(): Promise<AgentOverview> {
    await this.transition;
    return Promise.all(this.pollers.map((poller) => poller.refresh()));
  }

  latest(): AgentOverview {
    return this.pollers.map((poller) => poller.snapshot()).filter((snapshot) => snapshot !== null);
  }

  reload(): Promise<void> {
    return this.enqueue(() => this.load());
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
    void this.enqueue(async () => {
      if (isDeepStrictEqual(visible, this.visible)) {
        return;
      }
      this.visible = visible;
      await this.load();
    });
  }

  private async load(): Promise<void> {
    this.clear();
    const { visible } = this;
    const sources = visible.length === 0 ? [] : await this.deps.loadSources();
    const shown = sources.filter(({ kind }) => visible.includes(kind));
    this.pollers = shown.map(
      (source) =>
        new AgentSourcePoller({
          source,
          collector: this.deps.collector,
          timers: this.deps.timers,
          intervalMs: () => (this.views > 0 ? VISIBLE_REFRESH_MS : BACKGROUND_REFRESH_MS),
          publish: (snapshot) => {
            this.changes.publish({ type: 'source.changed', snapshot });
          },
        }),
    );
    this.changes.publish({ type: 'reset' });
    this.pollers.forEach((poller) => {
      void poller.refresh();
    });
  }

  private clear(): void {
    this.pollers.forEach((poller) => {
      poller.stop();
    });
    this.pollers = [];
  }

  private enqueue(work: () => Promise<void>): Promise<void> {
    this.transition = this.transition.then(work).catch((error: unknown) => {
      this.deps.logger.error('Agent overview could not change its state', { error });
    });
    return this.transition;
  }
}
