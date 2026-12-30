import type { AgentOverview, AgentSourceSnapshot } from '@relay/shared';
import { Button, Status } from '@relay/ui';
import { openSourceSetup } from '../connect/source-connection';
import { hasOutdatedRuns } from './outdated-runs';
import { dayAndTime } from './run-time';
import { SOURCE_NAME, SOURCE_STATUS } from './source-meta';

const isTroubled = ({ status }: AgentSourceSnapshot): boolean =>
  status === 'offline' || status === 'signInRequired';

export const troubledSources = (overview: AgentOverview): AgentOverview =>
  overview.filter(isTroubled);

export const notedSources = (overview: AgentOverview): AgentOverview =>
  overview.filter(({ status, detail }) => status === 'ok' && detail !== null);

export function AgentNote({ snapshot }: Pick<AgentTroubleProps, 'snapshot'>) {
  const name = SOURCE_NAME[snapshot.source];
  return (
    <div className="ag-trouble" role="status" aria-label={`${name}: upozornenie`}>
      <b>{name}</b>
      <span className="ag-trouble-t">
        {snapshot.detail}
        {hasOutdatedRuns(snapshot) ? ' Posledné známe úlohy sú označené ako staršie.' : null}
      </span>
    </div>
  );
}

export interface AgentTroubleProps {
  readonly snapshot: AgentSourceSnapshot;
  readonly now: Date;
}

export function AgentTrouble({ snapshot, now }: AgentTroubleProps) {
  const { source, status, detail, checkedAt } = snapshot;
  const { tone, label, action } = SOURCE_STATUS[status];
  const name = SOURCE_NAME[source];
  return (
    <div className="ag-trouble" role="status" aria-label={`${name}: ${label}`}>
      <b>{name}</b>
      <Status tone={tone} label={label} />
      <span className="ag-trouble-t">
        {detail === null ? null : `${detail} `}
        {hasOutdatedRuns(snapshot)
          ? `Údaje sú z posledného čítania, ${dayAndTime(checkedAt, now)}.`
          : null}
      </span>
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
    </div>
  );
}
