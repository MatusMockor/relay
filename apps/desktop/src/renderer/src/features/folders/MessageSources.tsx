import { useChatConnections, useShownChatEntries } from '@relay/client/react';
import { openSourceSetup } from '../connect/source-connection';
import { DiscordSource } from './DiscordSource';
import { SetupRow } from './SetupRow';
import { SidebarSection } from './SidebarSection';
import { SlackWorkspace } from './SlackWorkspace';
import type { SourceMenu } from './use-source-menu';
import type { SourceState, SourceStates } from './use-source-states';

const ADD_WORKSPACE = 'Pripojiť ďalší pracovný priestor';

function SlackWorkspaces({ menu }: { readonly menu: SourceMenu }) {
  const connections = useChatConnections().data ?? [];
  const entries = useShownChatEntries();
  return (
    <SidebarSection
      Heading="h5"
      title="Slack"
      collapseKey="sec:slack"
      add={{
        title: ADD_WORKSPACE,
        label: ADD_WORKSPACE,
        onAdd: () => {
          openSourceSetup('slack');
        },
      }}
    >
      {connections.map((connection) => (
        <SlackWorkspace
          key={connection.id}
          connection={connection}
          entries={entries.filter((entry) => entry.connection.id === connection.id)}
          menu={menu}
        />
      ))}
    </SidebarSection>
  );
}

function DiscordEntry({ state, menu }: { readonly state: SourceState; readonly menu: SourceMenu }) {
  if (state === 'hidden') {
    return null;
  }
  return state === 'connected' ? (
    <DiscordSource menu={menu} />
  ) : (
    <SetupRow source="discord" state={state} menu={menu} />
  );
}

export interface MessageSourcesProps {
  readonly states: SourceStates;
  readonly menu: SourceMenu;
}

export function MessageSources({ states: { slack, discord }, menu }: MessageSourcesProps) {
  if (slack === 'connected') {
    return (
      <>
        <SlackWorkspaces menu={menu} />
        <div className="src-gap" />
        <DiscordEntry state={discord} menu={menu} />
      </>
    );
  }
  if (slack === 'hidden' && discord === 'hidden') {
    return null;
  }
  return (
    <SidebarSection Heading="h5" title="Správy" collapseKey="sec:messages">
      {slack === 'hidden' ? null : <SetupRow source="slack" state={slack} menu={menu} />}
      <DiscordEntry state={discord} menu={menu} />
    </SidebarSection>
  );
}
