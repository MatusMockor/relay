import { useRealtimeSync } from '@relay/client/react';
import type { MouseEvent } from 'react';
import { ComposerScreen } from '../compose/ComposerScreen';
import { UnsentMails } from '../compose/UnsentMails';
import { MailScreen } from '../mail/MailScreen';
import { useScopeFallback } from '../mail/use-account-scope';
import { useMobileUi } from '../state/mobile-ui-store';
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
          {MOBILE_TABS.map(({ key, label }) => (
            <TabPanel key={key} tab={key} active={key === selected}>
              {key === 'mail' ? (
                <MailScreen />
              ) : (
                <header className="m-head">
                  <h1>{label}</h1>
                </header>
              )}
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
