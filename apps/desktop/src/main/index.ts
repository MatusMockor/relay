import { fileURLToPath } from 'node:url';
import { EventHub, ModeAwareBackground, systemClock, systemTimers } from '@relay/local-runtime';
import {
  type NotificationRequest,
  type PreviewKeyEvent,
  type TrackpadScrollEvent,
  WINDOW_SAVE_DEADLINE_MS,
} from '@relay/shared/ipc';
import { app, BrowserWindow, ipcMain, session } from 'electron';
import appIcon from '../../resources/icon.png?asset';
import { createRemoteAiSupervisor } from './ai/remote/create-remote-ai-supervisor';
import { createMainLogger } from './bootstrap/create-logger';
import { electronAttachmentLauncher } from './bootstrap/electron-attachment-launcher';
import { electronLocalPaths, electronPlatform } from './bootstrap/electron-platform';
import { electronDiscordService } from './bootstrap/discord-service-entry';
import { electronDiscordWeb } from './bootstrap/electron-discord-web';
import { electronAppUpdates } from './bootstrap/electron-updates';
import { MainWindowController } from './bootstrap/main-window-controller';
import { trackRendererSession } from './native/track-renderer-session';
import { electronMcpEntry } from './bootstrap/mcp-entry';
import { startNativeShell } from './bootstrap/native-shell';
import { createQuitGuard } from './bootstrap/quit-guard';
import { reportFatalError } from './bootstrap/report-fatal-error';
import { composeIpc } from './composition/compose-ipc';
import { createLocalRuntime } from './composition/local-runtime';
import { createWindowRecoveryCopies } from './composition/recovery-copies';
import { bakedGoogleClient } from './oauth/baked-google-client';
import { AttachmentPicker } from './files/attachment-picker';
import { ElectronFileDialog } from './files/electron-file-dialog';
import { PickedFileReader } from './files/picked-file-reader';
import { registerIpc } from './ipc/register-ipc';
import { createTrustedSenderPredicate } from './ipc/trusted-sender';
import { AgentOpenRequests } from './native/agents/agent-open-requests';
import { electronContextMenuFactory } from './native/context-menu';
import { WindowContextMenuPresenter } from './native/context-menu-presenter';
import { contextMenuWindow, electronWindows } from './native/context-menu-window';
import { MenuCommandRequests } from './native/menu-command-requests';
import { RendererView } from './native/renderer-view';
import { electronNativeTheme, electronThemedWindows } from './native/electron-native-theme';
import { NativeThemeSync } from './native/native-theme-sync';
import { acquireSingleInstance } from './native/single-instance';
import { restoreWindowState, trackWindowState } from './native/track-window-state';
import { ThreadOpenRequests } from './native/thread-open-requests';
import { WindowStateStore } from './native/window-state-store';
import { createAppDocumentPredicate } from './window/app-document';
import { createMainWindow } from './window/create-main-window';
import { FullScreenState } from './window/full-screen-state';
import { WindowCloseGuard } from './window/window-close-guard';
import { trackHistoryCommands } from './window/track-history-commands';
import { trackSwipeCommands } from './window/track-swipe-commands';
import { trackPreviewKeys } from './window/track-preview-keys';
import { trackTrackpadScroll } from './window/track-trackpad-scroll';
import { hardenSession } from './window/harden-session';

const rendererFileUrl = new URL('../renderer/index.html', import.meta.url);
const rendererUrl = app.isPackaged ? null : (process.env.ELECTRON_RENDERER_URL ?? null);

const isAppUrl = createAppDocumentPredicate(rendererUrl, rendererFileUrl.href);

const SHUTDOWN_DEADLINE_MS = 10_000;

interface RunningApp {
  stop(): Promise<void>;
}

interface WindowsRef {
  current: MainWindowController | null;
}

const startApp = async (windowsRef: WindowsRef): Promise<RunningApp> => {
  await app.whenReady();

  const paths = electronLocalPaths();
  const logger = createMainLogger(paths.logFile, app.isPackaged);
  const platform = electronPlatform();
  const runtime = createLocalRuntime({
    paths,
    ...platform,
    timers: systemTimers,
    clock: systemClock,
    logger,
    env: process.env,
    bakedGoogleClient,
    mcpEntry: electronMcpEntry(),
    discordService: electronDiscordService(),
    allowPlaintextMail: !app.isPackaged && process.env.RELAY_DEV_ALLOW_PLAINTEXT_MAIL === '1',
  });
  hardenSession(session.defaultSession);
  const updates = electronAppUpdates(logger);
  const threadOpens = new ThreadOpenRequests();
  const agentOpens = new AgentOpenRequests();
  const menuCommands = new MenuCommandRequests();
  const rendererView = new RendererView();
  const rendererNotifications = new EventHub<NotificationRequest>();
  const fullScreen = new FullScreenState();
  const trackpadScroll = new EventHub<TrackpadScrollEvent>();
  const previewKeys = new EventHub<PreviewKeyEvent>();
  const closeGuard = new WindowCloseGuard({
    timers: systemTimers,
    deadlineMs: WINDOW_SAVE_DEADLINE_MS,
    quit: () => {
      app.quit();
    },
    onTimeout: () => {
      logger.warn('Unsaved work was not confirmed in time, closing the window anyway');
    },
  });
  app.on('before-quit', () => {
    closeGuard.quitRequested();
  });
  const discordWeb = electronDiscordWeb({
    deviceSettings: runtime.infrastructure.deviceSettings,
    opener: platform.opener,
  });
  await discordWeb.start();

  const recoveryCopies = createWindowRecoveryCopies(paths);
  const unregisterIpc = registerIpc(
    ipcMain,
    composeIpc({
      app: {
        name: app.getName(),
        version: app.getVersion(),
        isPackaged: app.isPackaged,
        platform: process.platform,
        electronVersion: process.versions.electron,
      },
      ...runtime.ipc,
      attachmentPicker: new AttachmentPicker(new ElectronFileDialog(), new PickedFileReader()),
      attachmentLauncher: await electronAttachmentLauncher(logger),
      updates: updates.service,
      threadOpens,
      agentOpens,
      menuCommands,
      rendererView,
      rendererNotifications,
      fullScreen,
      trackpadScroll,
      previewKeys,
      closeGuard,
      recoveryCopies,
      contextMenu: new WindowContextMenuPresenter(
        contextMenuWindow(electronWindows),
        electronContextMenuFactory,
      ),
      discordWeb,
    }),
    createTrustedSenderPredicate(rendererUrl, rendererFileUrl.href),
    (ownerId) => {
      recoveryCopies.releaseOwner(ownerId);
    },
  );

  const themeSync = new NativeThemeSync(
    runtime.infrastructure.deviceSettings,
    electronNativeTheme(),
    electronThemedWindows(),
  );
  await themeSync.start();

  const windowState = new WindowStateStore(paths.windowState);
  const windows = new MainWindowController(async () => {
    const window = await createMainWindow({
      preloadPath: fileURLToPath(new URL('../preload/index.cjs', import.meta.url)),
      rendererUrl,
      rendererFile: fileURLToPath(rendererFileUrl),
      state: await restoreWindowState(windowState),
      opener: platform.opener,
      isAppUrl,
      platform: process.platform,
      theme: themeSync.current(),
      backgroundColor: themeSync.background(),
      icon: appIcon,
    });
    trackWindowState(window, windowState, logger);
    fullScreen.track(window);
    closeGuard.watch(window);
    trackHistoryCommands(window, (command) => {
      menuCommands.request(command);
    });
    if (process.platform === 'darwin') {
      trackSwipeCommands(window, (command) => {
        menuCommands.request(command);
      });
      trackTrackpadScroll(window.webContents, (event) => {
        trackpadScroll.publish(event);
      });
    }
    trackPreviewKeys(window.webContents, (key) => {
      previewKeys.publish({ key });
    });
    trackRendererSession(window, rendererView);
    return window;
  });
  windowsRef.current = windows;

  const background = new ModeAwareBackground(
    runtime.infrastructure.deviceSettings,
    runtime.background,
    logger,
  );
  const remoteAi = createRemoteAiSupervisor({
    deviceSettings: runtime.infrastructure.deviceSettings,
    sessions: runtime.serverSessions,
    registry: runtime.aiRunners,
    clock: systemClock,
    timers: systemTimers,
    logger,
  });
  const shell = startNativeShell({
    runtime,
    windows,
    threadOpens,
    agentOpens,
    isWindowFocused: () => BrowserWindow.getFocusedWindow() !== null,
    menuCommands,
    rendererView,
    rendererNotifications,
    updates: updates.service,
    logger,
  });
  await runtime.start();
  await windows.open();
  await background.start();
  await remoteAi.start();
  updates.start();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      windows.open().catch((error: unknown) => {
        logger.error('Failed to reopen the main window', { error });
      });
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  return {
    stop: async () => {
      updates.stop();
      themeSync.stop();
      unregisterIpc();
      shell.dispose();
      await Promise.all([background.stop(), remoteAi.stop(), discordWeb.stop()])
        .then(() => runtime.close())
        .catch((error: unknown) => {
          logger.error('Shutdown failed', { error });
        });
    },
  };
};

const runMain = (): void => {
  const windowsRef: WindowsRef = { current: null };
  const focusExisting = () => {
    windowsRef.current?.focus().catch((error: unknown) => {
      console.error('Relay could not show its window', error);
    });
  };
  if (!acquireSingleInstance(focusExisting)) {
    app.quit();
    return;
  }
  const running = startApp(windowsRef);
  app.on(
    'will-quit',
    createQuitGuard({
      teardown: async () => {
        await (await running).stop();
      },
      exit: () => {
        app.exit(0);
      },
      timers: systemTimers,
      deadlineMs: SHUTDOWN_DEADLINE_MS,
      onTimeout: () => {
        console.error('Relay shutdown did not finish in time, exiting anyway');
      },
    }),
  );
  running.catch(reportFatalError);
};

runMain();
