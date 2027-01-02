import { EventHub } from '@relay/local-runtime';
import {
  type AgentOverviewEvent,
  type AgentRun,
  type AgentSourceKind,
  type AgentSourceSnapshot,
  defaultAgentNotifications,
  NO_RUN_FACTS,
} from '@relay/shared/domain';
import {
  type AgentNotificationSettings,
  AgentNotifier,
} from '../../../src/main/native/agents/agent-notifier';
import type { MailNotification } from '../../../src/main/native/new-mail-notifier';
import { NotificationPause } from '../../../src/main/native/notification-pause';
import { PausableNotificationPresenter } from '../../../src/main/native/pausable-notification-presenter';
import { ManualTime } from './manual-time';
import { createTestLogger } from './memory-log-sink';
import { HERMES_REF } from './stub-agent-work';

export class AgentNotificationWorld {
  readonly time = new ManualTime();
  readonly changes = new EventHub<AgentOverviewEvent>();
  readonly shown: MailNotification[] = [];
  readonly withdrawn: AgentSourceKind[] = [];
  readonly pause = new NotificationPause(this.time, this.time);
  settings: AgentNotificationSettings = {
    agentNotifications: defaultAgentNotifications(),
    hiddenSources: [],
  };
  readKeys: string[] = [];
  readSettings = (): Promise<AgentNotificationSettings> => Promise.resolve(this.settings);
  readonly notifier = new AgentNotifier({
    changes: this.changes,
    settings: () => this.readSettings(),
    isRead: ({ id }) => this.readKeys.includes(id),
    presenter: new PausableNotificationPresenter(
      { show: (notification) => this.shown.push(notification) },
      this.pause,
    ),
    withdraw: (source) => this.withdrawn.push(source),
    timers: this.time,
    logger: createTestLogger().logger,
  });

  constructor() {
    this.notifier.start();
  }

  run(input: Partial<AgentRun> = {}): AgentRun {
    return {
      ...NO_RUN_FACTS,
      source: 'hermes',
      id: 'default/session-1',
      title: 'Prehľad úloh',
      state: 'working',
      project: 'Hlavný profil',
      machine: null,
      url: null,
      updatedAt: this.time.now().toISOString(),
      detail: null,
      work: HERMES_REF,
      ...input,
    };
  }

  other(input: Partial<AgentRun> = {}): AgentRun {
    const work = { ...HERMES_REF, sessionId: 'session-2' };
    return this.run({ id: 'default/session-2', work, ...input });
  }

  publish(runs: AgentRun[], snapshot: Partial<AgentSourceSnapshot> = {}): void {
    this.changes.publish({
      type: 'source.changed',
      snapshot: {
        source: 'hermes',
        status: 'ok',
        detail: null,
        limited: false,
        checkedAt: this.time.now().toISOString(),
        runs,
        ...snapshot,
      },
    });
  }

  async read(runs: AgentRun[], snapshot: Partial<AgentSourceSnapshot> = {}): Promise<void> {
    this.publish(runs, snapshot);
    await this.time.advance(15_000);
  }
}
