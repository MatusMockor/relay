import { Icon, IconButton, Tabs } from '@relay/ui';
import type { ComponentType } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { type RightTab, useUiStore } from '../../state/ui-store';
import { AgentWorkSide } from '../agent-work/AgentWorkSide';
import { AgentRunDetail } from '../agents/AgentRunDetail';
import { openRight, setRightOpen } from '../mail/navigation';
import { AiChatPane } from './AiChatPane';
import { CalendarPane } from './CalendarPane';
import { ContactPane, useContactIdle } from './ContactPane';
import { NextPane } from './NextPane';
import { panelTabs, PREVIEW_TITLE } from './panel-tabs';
import type { RightPanelContent } from './right-panel-content';
import { rightPanelOf } from './right-panel-state';

const OWN_PANE: Readonly<Record<Exclude<RightPanelContent, 'none'>, ComponentType>> = {
  next: NextPane,
  agentRun: AgentRunDetail,
  agentWork: AgentWorkSide,
  agentTalk: AgentWorkSide,
  mail: ContactPane,
};

function CloseButton() {
  return (
    <IconButton
      className="side-x"
      label="Zavrieť panel"
      shortcut={['I']}
      onClick={() => {
        setRightOpen(false);
      }}
    >
      <Icon name="x" />
    </IconButton>
  );
}

interface PanelHeadProps {
  readonly content: RightPanelContent;
  readonly tab: RightTab;
}

function PanelHead({ content, tab }: PanelHeadProps) {
  const idle = useContactIdle();
  const title = PREVIEW_TITLE[content];
  if (title !== undefined && tab === 'contact') {
    return (
      <div className="stabs side-h">
        <span className="side-t">{title}</span>
        <CloseButton />
      </div>
    );
  }
  const tabs = (
    <Tabs<RightTab>
      className="stabs"
      label="Pravý panel"
      items={panelTabs(content, idle)}
      active={tab}
      onSelect={openRight}
    />
  );
  if (content === 'mail') {
    return tabs;
  }
  return (
    <div className="side-tabs">
      {tabs}
      <CloseButton />
    </div>
  );
}

function OwnPane({ content }: { readonly content: RightPanelContent }) {
  const idle = useContactIdle();
  if (content === 'none') {
    return null;
  }
  const Pane = OWN_PANE[content];
  const title = PREVIEW_TITLE[content];
  if (title !== undefined) {
    return (
      <div className="spane" role="region" aria-label={title}>
        <Pane />
      </div>
    );
  }
  return (
    <div className="spane" role="tabpanel" aria-label={idle ? 'Prehľad' : 'Kontakt'}>
      <Pane />
    </div>
  );
}

export interface RightPanelProps {
  readonly width: number;
  readonly narrow: boolean;
}

export function RightPanel({ width, narrow }: RightPanelProps) {
  const { content, tab } = useUiStore(useShallow((state) => rightPanelOf(state, narrow)));
  return (
    <aside className="side" id="side" aria-label="Pravý panel" style={{ width }}>
      <PanelHead content={content} tab={tab} />
      {tab === 'contact' ? <OwnPane content={content} /> : null}
      {tab === 'ai' ? <AiChatPane /> : null}
      {tab === 'calendar' ? <CalendarPane /> : null}
    </aside>
  );
}
