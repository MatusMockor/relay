import {
  type AgentSourceKind,
  chatConversationId,
  slackConnectionId,
  type ThreadId,
  ThreadIdSchema,
} from '@relay/shared/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  type NotificationFactory,
  type ShownNotification,
  SystemNotificationPresenter,
} from '../../src/main/native/system-notification-presenter';

class OsNotification implements ShownNotification {
  closed = false;
  private clickListener: () => void = () => undefined;
  private dismissListener: () => void = () => undefined;

  constructor(readonly title: string) {}

  onClick(listener: () => void): void {
    this.clickListener = listener;
  }

  onDismiss(listener: () => void): void {
    this.dismissListener = listener;
  }

  show(): void {
    this.closed = false;
  }

  close(): void {
    this.closed = true;
    this.dismissListener();
  }

  click(): void {
    this.clickListener();
  }
}

class OsNotificationCenter implements NotificationFactory {
  readonly created: OsNotification[] = [];

  isSupported(): boolean {
    return true;
  }

  create(options: { title: string }): ShownNotification {
    const notification = new OsNotification(options.title);
    this.created.push(notification);
    return notification;
  }
}

describe('SystemNotificationPresenter', () => {
  it('keeps shown notifications until clicked and closes the rest on dispose', () => {
    const center = new OsNotificationCenter();
    let focused = 0;
    const presenter = new SystemNotificationPresenter(
      center,
      () => {
        focused += 1;
      },
      () => undefined,
    );

    presenter.show({ title: 'Jana', body: 'Ahoj', threadId: null });
    presenter.show({ title: 'Peter', body: 'Faktúra', threadId: null });
    center.created[0]?.click();
    presenter.dispose();

    expect(focused).toBe(1);
    expect(center.created.map((notification) => notification.closed)).toEqual([false, true]);
  });

  const clickRecorder = () => {
    const center = new OsNotificationCenter();
    const activity: string[] = [];
    const opened: ThreadId[] = [];
    const presenter = new SystemNotificationPresenter(
      center,
      () => {
        activity.push('focus');
      },
      (threadId) => {
        activity.push('open');
        opened.push(threadId);
      },
    );
    return { center, activity, opened, presenter };
  };

  it('focuses the app and opens the thread when a mail notification is clicked', () => {
    const { center, activity, opened, presenter } = clickRecorder();
    presenter.show({ title: 'Jana', body: 'Ahoj', threadId: ThreadIdSchema.parse('thr_1') });
    center.created[0]?.click();
    expect(activity).toEqual(['focus', 'open']);
    expect(opened).toEqual([ThreadIdSchema.parse('thr_1')]);
  });

  it('only focuses the app when a digest notification is clicked', () => {
    const { center, activity, presenter } = clickRecorder();
    presenter.show({ title: 'Relay', body: 'Máš 2 nové správy', threadId: null });
    center.created[0]?.click();
    expect(activity).toEqual(['focus']);
  });

  it('focuses the app and opens the conversation when a chat notification is clicked', () => {
    const center = new OsNotificationCenter();
    const activity: unknown[] = [];
    const presenter = new SystemNotificationPresenter(
      center,
      () => activity.push('focus'),
      (threadId) => activity.push(threadId),
      (target) => activity.push(target),
    );
    const conversation = {
      conversationId: chatConversationId(slackConnectionId('T1', 'U1'), 'C1'),
      threadTs: '1798531200.000100',
    };
    presenter.show({ title: 'Peter', body: 'Ahoj', threadId: null, conversation });
    center.created[0]?.click();
    expect(activity).toEqual(['focus', conversation]);
  });

  it('focuses the app and opens the agent run when its notification is clicked', () => {
    const center = new OsNotificationCenter();
    const activity: unknown[] = [];
    const presenter = new SystemNotificationPresenter(
      center,
      () => activity.push('focus'),
      () => undefined,
      () => undefined,
      (request) => activity.push(request),
    );
    const agentRun = { run: 't3:stroj/vlakno', work: null };
    presenter.show({ title: 'T3 Code · Zlyhalo', body: 'Web', threadId: null, agentRun });
    center.created[0]?.click();
    expect(activity).toEqual(['focus', agentRun]);
  });

  describe('of a source that was removed', () => {
    const agentRun = { run: 'hermes:work/1', work: null };
    let center: OsNotificationCenter;
    let activity: unknown[];
    let presenter: SystemNotificationPresenter;

    const show = (...agentSources: AgentSourceKind[]) => {
      presenter.show({ title: 'Agenti', body: '', threadId: null, agentRun, agentSources });
      return center.created.at(-1);
    };

    beforeEach(() => {
      center = new OsNotificationCenter();
      activity = [];
      presenter = new SystemNotificationPresenter(
        center,
        () => activity.push('focus'),
        () => undefined,
        () => undefined,
        (request) => activity.push(request),
      );
    });

    it('closes its notifications and a late click opens nothing of the new server', () => {
      const old = show('hermes');
      presenter.withdraw('hermes');
      expect(old?.closed).toBe(true);

      const fresh = show('hermes');
      old?.click();
      expect(activity).toEqual(['focus']);
      fresh?.click();
      expect(activity).toEqual(['focus', 'focus', agentRun]);
    });

    it('opens nothing also from a notification the system already put away', () => {
      const old = show('hermes');
      old?.close();
      presenter.withdraw('hermes');
      old?.click();
      expect(activity).toEqual(['focus']);
    });

    it('keeps the others and a joint one until its last source is gone', () => {
      presenter.show({ title: 'Jana', body: 'Ahoj', threadId: null });
      const joint = show('hermes', 'paperclip');
      const other = show('paperclip');
      presenter.withdraw('hermes');
      expect(center.created.map(({ closed }) => closed)).toEqual([false, false, false]);

      presenter.withdraw('paperclip');
      expect([center.created[0]?.closed, joint?.closed, other?.closed]).toEqual([
        false,
        true,
        true,
      ]);
    });
  });
});
