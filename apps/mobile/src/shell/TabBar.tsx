import { FolderIcon, Icon, type TabItem, Tabs } from '@relay/ui';
import { type MobileTab, useMobileUi } from '../state/mobile-ui-store';
import { tabIds } from './tab-ids';

export const MOBILE_TABS: readonly TabItem<MobileTab>[] = [
  { key: 'mail', label: 'Pošta', icon: <FolderIcon name="inbox" /> },
  { key: 'tasks', label: 'Úlohy', icon: <FolderIcon name="task" /> },
  { key: 'search', label: 'Hľadať', icon: <Icon name="search" size={22} strokeWidth={1.2} /> },
];

export function TabBar() {
  const tab = useMobileUi((state) => state.tab);
  const selectTab = useMobileUi((state) => state.selectTab);
  return (
    <Tabs
      items={MOBILE_TABS}
      active={tab}
      label="Hlavná navigácia"
      className="m-tabs"
      idsOf={tabIds}
      onSelect={selectTab}
    />
  );
}
