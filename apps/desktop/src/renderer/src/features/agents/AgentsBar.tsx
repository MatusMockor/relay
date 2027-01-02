import type { AgentSourceKind } from '@relay/shared';
import { cx, Icon, IconButton, Tabs } from '@relay/ui';
import { agentsFolder } from '../../state/folders';
import { selectFolder } from '../mail/navigation';
import { NewWorkButton } from './NewWorkButton';
import { SOURCE_NAME } from './source-meta';

const ALL = 'all';

export interface AgentsBarProps {
  readonly source: AgentSourceKind | null;
  readonly sources: readonly AgentSourceKind[];
  readonly lastRead: string | null;
  readonly refreshing: boolean;
  readonly onRefresh: () => void;
}

export function AgentsBar({ source, sources, lastRead, refreshing, onRefresh }: AgentsBarProps) {
  return (
    <div className="ag-bar">
      <Tabs<AgentSourceKind | typeof ALL>
        className="ag-tabs"
        label="Zdroj agentov"
        items={[
          { key: ALL, label: 'Všetci' },
          ...sources.map((key) => ({ key, label: SOURCE_NAME[key] })),
        ]}
        active={source ?? ALL}
        onSelect={(key) => {
          selectFolder(agentsFolder(key === ALL ? null : key));
        }}
      />
      <NewWorkButton source={source} />
      {lastRead === null ? null : <span className="ag-read">{lastRead}</span>}
      <IconButton
        label={refreshing ? 'Obnovujem' : 'Obnoviť'}
        className={cx(refreshing && 'ag-spin')}
        disabled={refreshing}
        onClick={onRefresh}
      >
        <Icon name="refresh" />
      </IconButton>
    </div>
  );
}
