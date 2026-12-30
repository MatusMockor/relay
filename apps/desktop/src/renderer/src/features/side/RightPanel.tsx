import { Icon, Spark, Tabs } from '@relay/ui';
import type { ComponentType } from 'react';
import { ALT } from '../../lib/platform-keys';
import { type RightTab, useUiStore } from '../../state/ui-store';
import { AgentRunDetail } from '../agents/AgentRunDetail';
import { openRight } from '../mail/navigation';
import { NextPreview } from '../next/NextPreview';
import { AiChatPane } from './AiChatPane';
import { CalendarPane } from './CalendarPane';
import { ContactPane, useContactIdle } from './ContactPane';
import type { RightPanelContent } from './right-panel-content';

const TABS = [
  { key: 'ai' as const, label: 'AI', icon: <Spark />, hint: `AI (${ALT}2)` },
  {
    key: 'calendar' as const,
    label: 'Kalendár',
    icon: <Icon name="calendar" />,
    hint: `Kalendár (${ALT}3)`,
  },
];

const PREVIEW: Readonly<
  Partial<Record<RightPanelContent, { label: string; Pane: ComponentType }>>
> = {
  next: { label: 'Náhľad', Pane: NextPreview },
  agentRun: { label: 'Detail úlohy', Pane: AgentRunDetail },
};

const previewTab = (label: string) => ({
  key: 'contact' as const,
  label,
  icon: <Icon name="layers" />,
  hint: `${label} (${ALT}1)`,
});

const contactTab = (idle: boolean) => ({
  key: 'contact' as const,
  label: idle ? 'Prehľad' : 'Kontakt',
  icon: <Icon name={idle ? 'sun' : 'user'} />,
  hint: `${idle ? 'Prehľad' : 'Kontakt'} (${ALT}1)`,
});

export interface RightPanelProps {
  readonly width: number;
  readonly content?: RightPanelContent;
}

export function RightPanel({ width, content = 'mail' }: RightPanelProps) {
  const tab = useUiStore((state) => state.rightTab);
  const idle = useContactIdle();
  const preview = PREVIEW[content];
  const first = preview === undefined ? contactTab(idle) : previewTab(preview.label);
  const Pane = preview?.Pane ?? ContactPane;
  return (
    <aside className="side" id="side" aria-label="Pravý panel" style={{ width }}>
      <Tabs<RightTab>
        className="stabs"
        label="Pravý panel"
        items={[first, ...TABS]}
        active={tab}
        onSelect={openRight}
      />
      {tab === 'contact' ? (
        <div className="spane" role="tabpanel" aria-label={first.label}>
          <Pane />
        </div>
      ) : null}
      {tab === 'ai' ? <AiChatPane /> : null}
      {tab === 'calendar' ? <CalendarPane /> : null}
    </aside>
  );
}
