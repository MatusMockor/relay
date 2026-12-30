import type { AgentOverview, AgentSourceKind } from '@relay/shared';
import { Button, Status } from '@relay/ui';
import { SOURCES } from '../../state/folders';
import { openSourceSetup } from '../connect/source-connection';
import { selectFolder } from '../mail/navigation';
import { AgentSourceLogo } from './AgentSourceLogo';
import { SOURCE_NAME, SOURCE_STATUS, type SourceStatusMeta } from './source-meta';

export interface AgentConnectionsProps {
  readonly sources: readonly AgentSourceKind[];
  readonly overview: AgentOverview;
  readonly failed: boolean;
}

const statusOf = (
  { overview, failed }: AgentConnectionsProps,
  source: AgentSourceKind,
): SourceStatusMeta => {
  const snapshot = overview.find((candidate) => candidate.source === source);
  if (snapshot !== undefined) {
    return SOURCE_STATUS[snapshot.status];
  }
  return { tone: 'off', label: failed ? 'Nezistené' : 'Zisťujem', action: null };
};

export function AgentConnections(props: AgentConnectionsProps) {
  return (
    <section className="ag-conns" aria-label="Pripojenia">
      <h3>Pripojenia</h3>
      <ul>
        {props.sources.map((source) => {
          const { tone, label, action } = statusOf(props, source);
          const name = SOURCE_NAME[source];
          return (
            <li key={source}>
              <AgentSourceLogo source={source} />
              <span className="ag-conn-n">{name}</span>
              <Status tone={tone} label={label} />
              {action === null ? null : (
                <Button
                  aria-label={`${action} ${name}`}
                  onClick={() => {
                    openSourceSetup(source);
                  }}
                >
                  {action}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        className="link"
        onClick={() => {
          selectFolder(SOURCES);
        }}
      >
        Spravovať zdroje
      </button>
    </section>
  );
}
