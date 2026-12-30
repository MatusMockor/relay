import { useRealtimeSync, useUserSettings } from '@relay/client/react';
import { cx, ResizeHandle } from '@relay/ui';
import { type CSSProperties, useEffect } from 'react';
import { useRemoteAutomationNotifications } from '../../data/hooks/use-remote-automation-notifications';
import { useAppContext } from '../../data/hooks/services-context';
import { setUi, useUiStore } from '../../state/ui-store';
import { useVisibleAgentClient } from '../agents/use-agent-overview';
import { useAgentSetupSync } from '../agents/use-agent-setup-query';
import { useStartFolder } from '../connect/use-start-folder';
import { ContextMenuHost } from '../context-menu/ContextMenuHost';
import { FolderSidebar } from '../folders/FolderSidebar';
import { useKeyboard } from '../keyboard/use-keyboard';
import { useHistoryRecording } from '../history/use-history-recording';
import { MailActionsProvider } from '../mail/MailActionsProvider';
import { useNotificationNavigation } from '../mail/use-notification-navigation';
import { AskAboutSelection } from '../quote-selection/AskAboutSelection';
import { rightPanelContentAt } from '../side/right-panel-content';
import { RightPanel } from '../side/RightPanel';
import { useSourceFolderValidation } from '../sources/use-source-folder-validation';
import { useTaskSystemFolderValidation } from '../task-systems/use-task-system-folder-validation';
import { useLayoutPersistence } from './layout-persistence';
import { useHistoryInputs } from './use-history-inputs';
import { useTrackpadSwipe } from './use-trackpad-swipe';
import { MainPanel } from './MainPanel';
import { OverlayHost } from './OverlayHost';
import { useScopeValidation } from './scope-validation';
import { TopBar } from './TopBar';
import { useTrayReporter } from '../updates/use-tray-reporter';
import { LIMITS, useLayout } from './use-layout';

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
  const commit = useLayoutPersistence();
  useScopeValidation();
  useTaskSystemFolderValidation();
  useSourceFolderValidation();
  useAgentSetupSync(useVisibleAgentClient());
  const starting = useStartFolder();
  const panel = useUiStore(rightPanelContentAt);
  const layout = useLayout(panel !== 'none');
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
      <main className="a-main">
        <TopBar leftVisible={layout.leftVisible} starting={starting} />
        <MainPanel starting={starting} />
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
              setUi({ rightOpen: false });
            }}
            onCommit={commit}
          />
          <RightPanel width={layout.rightPanel} content={panel} />
        </>
      ) : null}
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
