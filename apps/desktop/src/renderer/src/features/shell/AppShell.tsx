import { useRealtimeSync, useUserSettings } from '@relay/client/react';
import { cx, ResizeHandle } from '@relay/ui';
import { type CSSProperties, useEffect } from 'react';
import { useRemoteAutomationNotifications } from '../../data/hooks/use-remote-automation-notifications';
import { useAppContext } from '../../data/hooks/services-context';
import { setUi, useUiStore } from '../../state/ui-store';
import { WorkMemoryKeeper } from '../agent-work/live/WorkMemoryKeeper';
import { useVisibleAgentClient } from '../agents/use-agent-overview';
import { useAgentStream } from '../agents/use-agent-stream';
import { useStartFolder } from '../connect/use-start-folder';
import { ContextMenuHost } from '../context-menu/ContextMenuHost';
import { FolderSidebar } from '../folders/FolderSidebar';
import { useKeyboard } from '../keyboard/use-keyboard';
import { useHistoryRecording } from '../history/use-history-recording';
import { MailActionsProvider } from '../mail/MailActionsProvider';
import { setRightOpen } from '../mail/navigation';
import { useAgentRunOpens } from '../agent-notifications/use-agent-run-opens';
import { useNotificationNavigation } from '../mail/use-notification-navigation';
import { SeenRunsKeeper } from '../next/SeenRunsKeeper';
import { AskAboutSelection } from '../quote-selection/AskAboutSelection';
import { RightPanel } from '../side/RightPanel';
import { useSourceFolderValidation } from '../sources/use-source-folder-validation';
import { useTaskSystemFolderValidation } from '../task-systems/use-task-system-folder-validation';
import { useLayoutPersistence } from './layout-persistence';
import { useHistoryInputs } from './use-history-inputs';
import { useTrackpadSwipe } from './use-trackpad-swipe';
import { MainPanel } from './MainPanel';
import { OverlayHost } from './OverlayHost';
import { useRowReveal } from './use-row-reveal';
import { useScopeValidation } from './scope-validation';
import { TopBar } from './TopBar';
import { useTrayReporter } from '../updates/use-tray-reporter';
import { useWindowTitle } from './use-window-title';
import { LIMITS } from './layout-model';
import { useLayout } from './use-layout';
import { ViewFooter } from './ViewFooter';

const resize = (key: 'sidebar' | 'rightPanel') => (width: number) => {
  setUi((state) => ({ widths: { ...state.widths, [key]: width } }));
};

function Shell() {
  useHistoryRecording();
  useKeyboard();
  useHistoryInputs();
  useTrackpadSwipe();
  const { platform } = useAppContext();
  useRealtimeSync();
  useRemoteAutomationNotifications(platform);
  useTrayReporter();
  useNotificationNavigation();
  useAgentRunOpens();
  const commit = useLayoutPersistence();
  useScopeValidation();
  useWindowTitle();
  useTaskSystemFolderValidation();
  useSourceFolderValidation();
  useAgentStream(useVisibleAgentClient());
  const starting = useStartFolder();
  const layout = useLayout();
  const reveal = useRowReveal(layout);
  const composing = useUiStore((state) => state.overlay?.kind === 'compose');
  const settings = useUserSettings();
  useEffect(() => {
    document.body.classList.toggle('dense', settings.data?.density === 'compact');
  }, [settings.data?.density]);
  return (
    <div
      className={cx('app', composing && 'composing')}
      style={
        {
          '--side-w': `${String(layout.rightPanel)}px`,
          '--fold-w': `${String(layout.leftVisible ? layout.sidebar : 0)}px`,
        } as CSSProperties
      }
    >
      {layout.leftVisible ? (
        <>
          <FolderSidebar width={layout.sidebar} />
          <ResizeHandle
            edge="left"
            label="Šírka priečinkov"
            controls="fold"
            width={layout.sidebar}
            limits={LIMITS.sidebar}
            onResize={resize('sidebar')}
            onCollapse={() => {
              setUi({ leftUser: false });
            }}
            onCommit={commit}
          />
        </>
      ) : null}
      <main className="a-main" {...reveal}>
        <TopBar
          leftVisible={layout.leftVisible}
          rightVisible={layout.rightPanel > 0}
          starting={starting}
        />
        <MainPanel starting={starting} />
        {starting ? null : <ViewFooter />}
      </main>
      {layout.rightPanel > 0 ? (
        <>
          <ResizeHandle
            edge="right"
            label="Šírka pravého panela"
            controls="side"
            width={layout.rightPanel}
            limits={LIMITS.rightPanel}
            onResize={resize('rightPanel')}
            onCollapse={() => {
              setRightOpen(false);
            }}
            onCommit={commit}
          />
          <RightPanel width={layout.rightPanel} narrow={layout.narrow} />
        </>
      ) : null}
      <SeenRunsKeeper />
      <WorkMemoryKeeper />
      <AskAboutSelection />
      <OverlayHost />
      <ContextMenuHost />
    </div>
  );
}

export function AppShell() {
  return (
    <MailActionsProvider>
      <Shell />
    </MailActionsProvider>
  );
}
