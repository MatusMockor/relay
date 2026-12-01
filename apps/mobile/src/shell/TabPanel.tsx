import type { ReactNode } from 'react';
import type { MobileTab } from '../state/mobile-ui-store';
import { tabIds } from './tab-ids';

export interface TabPanelProps {
  readonly tab: MobileTab;
  readonly active: boolean;
  readonly children: ReactNode;
}

export function TabPanel({ tab, active, children }: TabPanelProps) {
  const ids = tabIds(tab);
  return (
    <section
      id={ids.panel}
      className="m-screen"
      role="tabpanel"
      aria-labelledby={ids.tab}
      tabIndex={active ? 0 : -1}
      inert={!active}
      style={{ visibility: active ? undefined : 'hidden' }}
    >
      {children}
    </section>
  );
}
