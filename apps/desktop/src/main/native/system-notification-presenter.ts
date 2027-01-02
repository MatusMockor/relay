import type { AgentRunOpenRequest, AgentSourceKind, ThreadId } from '@relay/shared/domain';
import type { ConversationOpenTarget } from '@relay/shared/ipc';
import type { MailNotification, NotificationPresenter } from './new-mail-notifier';

export interface ShownNotification {
  onClick(listener: () => void): void;
  onDismiss(listener: () => void): void;
  show(): void;
  close(): void;
}

export interface NotificationFactory {
  isSupported(): boolean;
  create(options: { title: string; body: string; silent: boolean }): ShownNotification;
}

export class SystemNotificationPresenter implements NotificationPresenter {
  private readonly active = new Map<ShownNotification, () => boolean>();
  private readonly generations = new Map<AgentSourceKind, number>();

  constructor(
    private readonly notifications: NotificationFactory,
    private readonly focusApp: () => void,
    private readonly openThread: (threadId: ThreadId) => void,
    private readonly openConversation: (target: ConversationOpenTarget) => void = () => undefined,
    private readonly openAgentRun: (request: AgentRunOpenRequest) => void = () => undefined,
  ) {}

  show(notification: MailNotification): void {
    if (!this.notifications.isSupported()) {
      return;
    }
    const native = this.notifications.create({
      title: notification.title,
      body: notification.body,
      silent: false,
    });
    const isCurrent = this.generationOf(notification);
    this.active.set(native, isCurrent);
    native.onClick(() => {
      this.active.delete(native);
      this.focusApp();
      if (isCurrent()) {
        this.open(notification);
      }
    });
    native.onDismiss(() => {
      this.active.delete(native);
    });
    native.show();
  }

  withdraw(source: AgentSourceKind): void {
    this.generations.set(source, this.generation(source) + 1);
    [...this.active]
      .filter(([, isCurrent]) => !isCurrent())
      .forEach(([native]) => {
        this.active.delete(native);
        native.close();
      });
  }

  private generation(source: AgentSourceKind): number {
    return this.generations.get(source) ?? 0;
  }

  private generationOf({ agentSources = [] }: MailNotification): () => boolean {
    const shown = agentSources.map((source) => [source, this.generation(source)] as const);
    return () =>
      shown.length === 0 || shown.some(([source, each]) => this.generation(source) === each);
  }

  private open({ threadId, conversation, agentRun }: MailNotification): void {
    if (threadId !== null) {
      this.openThread(threadId);
      return;
    }
    if (conversation !== undefined) {
      this.openConversation(conversation);
      return;
    }
    if (agentRun !== undefined) {
      this.openAgentRun(agentRun);
    }
  }

  dispose(): void {
    const remaining = [...this.active.keys()];
    this.active.clear();
    remaining.forEach((native) => {
      native.close();
    });
  }
}
