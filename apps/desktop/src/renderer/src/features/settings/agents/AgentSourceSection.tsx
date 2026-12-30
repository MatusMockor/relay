import { describeError } from '@relay/client';
import type { AgentOverviewSetup, AgentSourceKind } from '@relay/shared';
import { Button } from '@relay/ui';
import type { ReactNode } from 'react';
import { useSourceVisible } from '../../../data/hooks/use-source-visibility';
import type { AgentOverviewClient } from '../../agents/agent-overview-client';
import { SOURCE_NAME } from '../../agents/source-meta';
import { useAgentOverviewClient } from '../../agents/use-agent-overview';
import { SectionHeader } from '../SectionHeader';
import { SettingRow } from '../SettingRow';
import { SourceOff } from '../SourceOff';
import { useAgentSetup } from './use-agent-setup';

export interface AgentSourceSectionProps {
  readonly source: AgentSourceKind;
  readonly lead: string;
  readonly children: (client: AgentOverviewClient, setup: AgentOverviewSetup) => ReactNode;
}

type LoadedSetupProps = Pick<AgentSourceSectionProps, 'children'> & {
  readonly client: AgentOverviewClient;
};

function LoadedSetup({ client, children }: LoadedSetupProps) {
  const { data, error, refetch } = useAgentSetup(client);
  if (data !== undefined) {
    return children(client, data);
  }
  if (error === null) {
    return <p role="status">Načítavam nastavenie…</p>;
  }
  return (
    <SettingRow title="Nastavenie sa nepodarilo načítať" description={describeError(error)}>
      <Button
        onClick={() => {
          void refetch();
        }}
      >
        Skúsiť znova
      </Button>
    </SettingRow>
  );
}

export function AgentSourceSection({ source, lead, children }: AgentSourceSectionProps) {
  const client = useAgentOverviewClient();
  const visible = useSourceVisible(source);
  const title = SOURCE_NAME[source];
  if (client === null) {
    return (
      <SectionHeader title={title}>
        {`${title} sa dá pripojiť len v aplikácii Relay pre počítač.`}
      </SectionHeader>
    );
  }
  if (!visible) {
    return <SourceOff title={title} sources={[source]} />;
  }
  return (
    <>
      <SectionHeader title={title}>{lead}</SectionHeader>
      <LoadedSetup client={client}>{children}</LoadedSetup>
    </>
  );
}
