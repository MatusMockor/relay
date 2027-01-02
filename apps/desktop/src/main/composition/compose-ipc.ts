import type { Logger } from '@relay/engine';
import type {
  DeviceSettingsStore,
  EventHub,
  GoogleOAuthCoordinator,
  SecretStore,
} from '@relay/local-runtime';
import {
  type ChatHandlerDeps,
  createChatHandlers,
  createChatStreamHandlers,
  createIpcErrorReporter,
  createLocalInvokeHandlers,
  createLocalStreamHandlers,
  createOAuthHandlers,
  IpcInvokeRouter,
  IpcStreamRouter,
  type LocalIpcDeps,
  mergeInvokeHandlers,
  mergeStreamHandlers,
} from '@relay/local-runtime/ipc';
import type { NotificationRequest, PreviewKeyEvent, TrackpadScrollEvent } from '@relay/shared/ipc';
import {
  type AgentOverviewHandlerDeps,
  createAgentOverviewInvokeHandlers,
  createAgentOverviewStreamHandlers,
} from '../agent-overview/agent-overview-handlers';
import {
  type AgentWorkHandlerDeps,
  createAgentWorkInvokeHandlers,
  createAgentWorkStreamHandlers,
} from '../agent-work/agent-work-handlers';
import { ReceivedFileOpener } from '../agent-work/received-file-opener';
import {
  type AiHandlerDeps,
  createAiInvokeHandlers,
  createAiStreamHandlers,
} from '../handlers/ai-handlers';
import {
  createDiscordCheckHandlers,
  createDiscordCheckStreamHandlers,
  type DiscordCheckHandlerDeps,
} from '../discord-launch/checks/discord-check-handlers';
import {
  createDiscordLaunchHandlers,
  createDiscordLaunchStreamHandlers,
  type DiscordLaunchHandlerDeps,
} from '../discord-launch/discord-launch-handlers';
import {
  createDiscordWebHandlers,
  type DiscordWebHandlerDeps,
} from '../discord-web/discord-web-handlers';
import { createAppInfoHandler, type AppMetadata } from '../handlers/app-info';
import { createContextMenuHandlers } from '../handlers/context-menu-handlers';
import { createDeviceSettingsHandlers } from '../handlers/device-settings-handlers';
import { createAttachmentLauncherHandlers } from '../handlers/attachment-launcher-handlers';
import { createAttachmentPickerHandlers } from '../handlers/attachment-picker-handlers';
import { createMenuCommandStreamHandlers } from '../handlers/menu-command-handlers';
import {
  createAgentOpenStreamHandlers,
  createNotificationInvokeHandlers,
  createNotificationStreamHandlers,
} from '../handlers/notification-handlers';
import { createGoogleCalendarOAuthHandlers } from '../handlers/google-calendar-oauth-handlers';
import { createRecoveryCopyHandlers } from '../handlers/recovery-copy-handlers';
import { createSecureHandlers } from '../handlers/secure-handlers';
import { createSessionHandlers } from '../handlers/session-handlers';
import { createPreviewKeyStreamHandlers } from '../handlers/preview-key-handlers';
import { createSourceSetupHandlers } from '../handlers/source-setup-handlers';
import { createTrackpadStreamHandlers } from '../handlers/trackpad-handlers';
import { createTrayInvokeHandlers } from '../handlers/tray-handlers';
import {
  createUpdateInvokeHandlers,
  createUpdateStreamHandlers,
} from '../handlers/update-handlers';
import {
  createWindowCloseInvokeHandlers,
  createWindowCloseStreamHandlers,
} from '../handlers/window-close-handlers';
import { createWindowStreamHandlers } from '../handlers/window-handlers';
import type { IpcRouters } from '../ipc/register-ipc';
import { createLauncherHandlers, type LauncherHandlerDeps } from '../launcher/launcher-handlers';
import type { ServerSessions } from '../ai/remote/server-sessions';
import type { AttachmentLauncher } from '../files/attachment-launcher';
import type { AttachmentPicker } from '../files/attachment-picker';
import type { AgentOpenRequests } from '../native/agents/agent-open-requests';
import type { ContextMenuPresenter } from '../native/context-menu-presenter';
import type { MenuCommandRequests } from '../native/menu-command-requests';
import type { RendererView } from '../native/renderer-view';
import type { WindowRecoveryCopies } from '../recovery/window-recovery-copies';
import type { ThreadOpenRequests } from '../native/thread-open-requests';
import type { GoogleCalendarOAuthCoordinator } from '../oauth/google-calendar-oauth-coordinator';
import type { UpdateService } from '../updates/update-service';
import type { FullScreenState } from '../window/full-screen-state';
import type { WindowCloseGuard } from '../window/window-close-guard';

export interface MainProcessContext {
  readonly app: AppMetadata;
  readonly logger?: Logger;
  readonly deviceSettings?: DeviceSettingsStore;
  readonly secrets?: SecretStore;
  readonly sessions?: ServerSessions;
  readonly oauth?: GoogleOAuthCoordinator;
  readonly calendarOAuth?: GoogleCalendarOAuthCoordinator;
  readonly ai?: AiHandlerDeps;
  readonly agentOverview?: AgentOverviewHandlerDeps;
  readonly agentWork?: AgentWorkHandlerDeps;
  readonly local?: LocalIpcDeps;
  readonly chat?: ChatHandlerDeps;
  readonly attachmentPicker?: AttachmentPicker;
  readonly attachmentLauncher?: AttachmentLauncher;
  readonly updates?: UpdateService;
  readonly threadOpens?: ThreadOpenRequests;
  readonly agentOpens?: AgentOpenRequests;
  readonly menuCommands?: MenuCommandRequests;
  readonly rendererView?: RendererView;
  readonly rendererNotifications?: EventHub<NotificationRequest>;
  readonly fullScreen?: FullScreenState;
  readonly trackpadScroll?: EventHub<TrackpadScrollEvent>;
  readonly previewKeys?: EventHub<PreviewKeyEvent>;
  readonly closeGuard?: WindowCloseGuard;
  readonly recoveryCopies?: WindowRecoveryCopies;
  readonly contextMenu?: ContextMenuPresenter;
  readonly launcher?: LauncherHandlerDeps;
  readonly discordLaunch?: DiscordLaunchHandlerDeps & DiscordCheckHandlerDeps;
  readonly discordWeb?: DiscordWebHandlerDeps;
}

const optional = <Deps, Handlers>(
  deps: Deps | undefined,
  create: (deps: Deps) => Handlers,
): Handlers | Record<string, never> => (deps === undefined ? {} : create(deps));

export const composeIpc = (context: MainProcessContext): IpcRouters => ({
  invoke: new IpcInvokeRouter(
    mergeInvokeHandlers(
      { 'app.getInfo': createAppInfoHandler(context.app) },
      optional(context.deviceSettings, createDeviceSettingsHandlers),
      optional(context.secrets, createSecureHandlers),
      optional(context.sessions, createSessionHandlers),
      optional(context.oauth, createOAuthHandlers),
      optional(context.calendarOAuth, createGoogleCalendarOAuthHandlers),
      optional(context.ai, createAiInvokeHandlers),
      optional(context.agentOverview, createAgentOverviewInvokeHandlers),
      optional(context.agentWork, (work) =>
        createAgentWorkInvokeHandlers(
          work,
          context.attachmentLauncher && new ReceivedFileOpener(context.attachmentLauncher),
        ),
      ),
      optional(context.local, createLocalInvokeHandlers),
      optional(context.chat, createChatHandlers),
      optional(context.attachmentPicker, createAttachmentPickerHandlers),
      optional(context.attachmentLauncher, createAttachmentLauncherHandlers),
      optional(context.updates, createUpdateInvokeHandlers),
      optional(context.rendererView, createTrayInvokeHandlers),
      optional(context.rendererNotifications, createNotificationInvokeHandlers),
      optional(context.closeGuard, createWindowCloseInvokeHandlers),
      optional(context.recoveryCopies, createRecoveryCopyHandlers),
      optional(context.contextMenu, createContextMenuHandlers),
      optional(context.launcher, createLauncherHandlers),
      optional(context.discordLaunch, createDiscordLaunchHandlers),
      optional(context.discordLaunch, createDiscordCheckHandlers),
      optional(context.discordWeb, createDiscordWebHandlers),
      createSourceSetupHandlers({
        chat: context.chat,
        agentOverview: context.agentOverview,
        discordLaunch: context.discordLaunch,
      }),
    ),
    createIpcErrorReporter(context.logger),
  ),
  streams: new IpcStreamRouter(
    mergeStreamHandlers(
      optional(context.ai, createAiStreamHandlers),
      optional(context.agentOverview, createAgentOverviewStreamHandlers),
      optional(context.agentWork, createAgentWorkStreamHandlers),
      optional(context.discordLaunch, createDiscordLaunchStreamHandlers),
      optional(context.discordLaunch, createDiscordCheckStreamHandlers),
      optional(context.local, (local) => createLocalStreamHandlers(local.hub)),
      optional(context.chat, createChatStreamHandlers),
      optional(context.updates, createUpdateStreamHandlers),
      optional(context.threadOpens, createNotificationStreamHandlers),
      optional(context.agentOpens, createAgentOpenStreamHandlers),
      optional(context.menuCommands, createMenuCommandStreamHandlers),
      optional(context.fullScreen, createWindowStreamHandlers),
      optional(context.trackpadScroll, createTrackpadStreamHandlers),
      optional(context.previewKeys, createPreviewKeyStreamHandlers),
      optional(context.closeGuard, createWindowCloseStreamHandlers),
    ),
    createIpcErrorReporter(context.logger),
  ),
});
