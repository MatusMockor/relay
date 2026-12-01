import type { MobileTab } from '../state/mobile-ui-store';

export const tabIds = (tab: MobileTab) => ({ tab: `tab-${tab}`, panel: `panel-${tab}` });
