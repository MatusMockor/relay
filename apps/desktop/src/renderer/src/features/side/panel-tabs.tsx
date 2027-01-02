import { Icon, Spark, type TabItem } from '@relay/ui';
import { ALT } from '../../lib/platform-keys';
import type { RightTab } from '../../state/ui-store';
import type { RightPanelContent } from './right-panel-content';

export const PREVIEW_TITLE: Readonly<Partial<Record<RightPanelContent, string>>> = {
  next: 'Náhľad',
  agentRun: 'Detail úlohy',
  agentWork: 'Detail úlohy',
  agentTalk: 'Detail rozhovoru',
};

const TOOL_TABS: readonly TabItem<RightTab>[] = [
  { key: 'ai', label: 'AI', icon: <Spark />, hint: `AI (${ALT}2)` },
  {
    key: 'calendar',
    label: 'Kalendár',
    icon: <Icon name="calendar" />,
    hint: `Kalendár (${ALT}3)`,
  },
];

const contactTab = (idle: boolean): TabItem<RightTab> => ({
  key: 'contact',
  label: idle ? 'Prehľad' : 'Kontakt',
  icon: <Icon name={idle ? 'sun' : 'user'} />,
  hint: `${idle ? 'Prehľad' : 'Kontakt'} (${ALT}1)`,
});

const previewTab = (label: string): TabItem<RightTab> => ({
  key: 'contact',
  label,
  hint: `${label} (${ALT}1)`,
});

export const panelTabs = (
  content: RightPanelContent,
  idle: boolean,
): readonly TabItem<RightTab>[] => {
  if (content === 'none') {
    return TOOL_TABS;
  }
  const title = PREVIEW_TITLE[content];
  return [title === undefined ? contactTab(idle) : previewTab(title), ...TOOL_TABS];
};
