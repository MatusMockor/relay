import type { Logger } from '@relay/engine';
import { type EventHub, systemTimers } from '@relay/local-runtime';
import { resolveNotificationDelivery } from '@relay/shared/domain';
import type { NotificationRequest } from '@relay/shared/ipc';
import { app } from 'electron';
import type { LocalRuntime } from '../composition/local-runtime';
import { aboutPanelOptions } from '../native/about-panel';
import { AgentNotifier } from '../native/agents/agent-notifier';
import type { AgentOpenRequests } from '../native/agents/agent-open-requests';
import { AutomationNotifier } from '../native/automation-notifier';
import type { MenuCommandRequests } from '../native/menu-command-requests';
import { electronNotifications } from '../native/electron-notification-factory';
import { installAppMenu } from '../native/install-app-menu';
import { NewChatNotifier } from '../native/new-chat-notifier';
import { NewMailNotifier } from '../native/new-mail-notifier';
import { NotificationPause } from '../native/notification-pause';
import { PausableNotificationPresenter } from '../native/pausable-notification-presenter';
import type { RendererView } from '../native/renderer-view';
import { SessionNotificationRelay } from '../native/session-notification-relay';
import { SystemNotificationPresenter } from '../native/system-notification-presenter';
import type { ThreadOpenRequests } from '../native/thread-open-requests';
import { createUpdateCheckCommand, type UpdateChecker } from '../native/update-check-command';
import { createWindowCommand } from '../native/window-command';
import type { MainWindowController } from './main-window-controller';
import { startTrayShell } from './tray-shell';

export interface NativeShell {
  dispose(): void;
}

export interface NativeShellDeps {
  readonly runtime: LocalRuntime;
  readonly windows: MainWindowController;
  readonly threadOpens: ThreadOpenRequests;
  readonly agentOpens: AgentOpenRequests;
  readonly isWindowFocused: () => boolean;
  readonly menuCommands: MenuCommandRequests;
  readonly rendererView: RendererView;
  readonly rendererNotifications: EventHub<NotificationRequest>;
  readonly updates: UpdateChecker;
  readonly logger: Logger;
}

const installAboutPanel = (): void => {
  if (process.platform !== 'darwin') {
    return;
  }
  app.setAboutPanelOptions(aboutPanelOptions(app.getName(), app.getVersion()));
};

export const startNativeShell = (deps: NativeShellDeps): NativeShell => {
  const { runtime, windows, threadOpens, menuCommands, updates, logger } = deps;
  const focus = () => {
    windows.focus().catch((error: unknown) => {
      logger.error('Failed to show the main window', { error });
    });
  };
  const checkForUpdates = createUpdateCheckCommand({
    updates,
    showWindow: focus,
    openAbout: () => {
      menuCommands.request({ command: 'open-about' });
    },
    logger,
  });
  const sendToWindow = createWindowCommand({
    showWindow: focus,
    requestCommand: (command) => {
      menuCommands.request(command);
    },
  });
  installAboutPanel();
  installAppMenu({
    platform: process.platform,
    appName: app.getName(),
    isDevelopment: !app.isPackaged,
    onCompose: () => {
      sendToWindow({ command: 'compose' });
    },
    onSyncMail: () => {
      sendToWindow({ command: 'sync-mail' });
    },
    onCheckForUpdates: checkForUpdates,
  });
  const { hub, clock } = runtime.infrastructure;
  const pause = new NotificationPause(clock, systemTimers);
  const tray = startTrayShell({
    runtime,
    rendererView: deps.rendererView,
    pause,
    showWindow: focus,
    sendToWindow,
    checkForUpdates,
    logger,
  });
  const system = new SystemNotificationPresenter(
    electronNotifications,
    focus,
    (threadId) => {
      threadOpens.request(threadId);
    },
    (target) => {
      threadOpens.requestConversation(target);
    },
    (request) => {
      deps.agentOpens.request(request);
    },
  );
  const presenter = new PausableNotificationPresenter(system, pause);
  const notifier = new NewMailNotifier({
    hub,
    presenter,
    preferences: () => runtime.userSettings(),
    policy: resolveNotificationDelivery,
    clock,
    timers: systemTimers,
    logger,
  });
  const automations = new AutomationNotifier(hub, presenter);
  const chat = new NewChatNotifier({
    hub: runtime.chat.runtime.hub,
    source: runtime.chat.notifications,
    presenter,
    enabled: runtime.chat.enabled,
    preferences: () => runtime.userSettings(),
    clock,
    timers: systemTimers,
    logger,
  });
  const agents = new AgentNotifier({
    changes: runtime.agents.changes,
    settings: () => runtime.infrastructure.deviceSettings.get(),
    isRead: (run) => deps.isWindowFocused() && runtime.agents.isOpen(run),
    presenter,
    withdraw: (source) => {
      system.withdraw(source);
    },
    timers: systemTimers,
    logger,
  });
  notifier.start();
  automations.start();
  chat.start();
  agents.start();
  const relay = new SessionNotificationRelay({
    view: deps.rendererView,
    gate: pause,
    createPresenter: (openThread) =>
      new SystemNotificationPresenter(electronNotifications, focus, openThread),
    openThread: (threadId) => {
      threadOpens.request(threadId);
    },
  });
  relay.start();
  const stopRelaying = deps.rendererNotifications.subscribe((request) => {
    relay.show(request);
  });
  return {
    dispose: () => {
      notifier.stop();
      automations.stop();
      chat.stop();
      agents.stop();
      stopRelaying();
      relay.stop();
      system.dispose();
      pause.dispose();
      tray.dispose();
    },
  };
};
