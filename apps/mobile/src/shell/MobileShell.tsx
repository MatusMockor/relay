import { useRealtimeSync } from '@relay/client/react';
import type { MouseEvent, ReactNode } from 'react';
import { ComposerScreen } from '../compose/ComposerScreen';
import { UnsentMails } from '../compose/UnsentMails';
import { MailScreen } from '../mail/MailScreen';
import { useScopeFallback } from '../mail/use-account-scope';
import { type MobileTab, useMobileUi } from '../state/mobile-ui-store';
import { TasksScreen } from '../tasks/TasksScreen';
import { ThreadScreen } from '../thread/ThreadScreen';
import { DemoBadge } from './DemoBadge';
import { useModalSurface } from './modal-surfaces';
import { pressedControlProps } from './pressed-control';
import { MOBILE_TABS, TabBar } from './TabBar';
import { TabPanel } from './TabPanel';
import { ToastHost } from './ToastHost';
import { useTapGuard } from './use-tap-guard';

const keepFocus = (event: MouseEvent): void => {
  if (event.target !== event.currentTarget) {
    return;
  }
  event.preventDefault();
};

const SCREENS: Readonly<Record<MobileTab, ReactNode>> = {
  mail: <MailScreen />,
  tasks: <TasksScreen />,
  search: (
    <header className="m-head">
      <h1>Hľadať</h1>
    </header>
  ),
};

export function MobileShell() {
  useRealtimeSync();
  useScopeFallback();
  const selected = useMobileUi((state) => state.tab);
  const opened = useMobileUi((state) => state.opened);
  const composer = useMobileUi((state) => state.composer);
  const background = useModalSurface();
  const guardTap = useTapGuard(opened !== null || composer !== null);
  return (
    <div className="m-app" onMouseDown={keepFocus} {...pressedControlProps}>
      <div ref={background} className="m-background" onClickCapture={guardTap}>
        <DemoBadge />
        <UnsentMails />
        <main className="m-screens">
          {MOBILE_TABS.map(({ key }) => (
            <TabPanel key={key} tab={key} active={key === selected}>
              {SCREENS[key]}
            </TabPanel>
          ))}
        </main>
        <TabBar />
      </div>
      {opened === null ? null : <ThreadScreen key={opened.threadId} {...opened} />}
      {composer === null ? null : <ComposerScreen opened={composer} />}
      <ToastHost />
    </div>
  );
}
