import type { AgentOverview } from '@relay/shared';
import { AgentRunRow } from './AgentRunRow';
import { AgentsNotice } from './AgentsNotice';
import { groupRuns } from './run-groups';

export interface AgentRunGroupsProps {
  readonly overview: AgentOverview;
  readonly now: Date;
}

export function AgentRunGroups({ overview, now }: AgentRunGroupsProps) {
  const groups = groupRuns(overview);
  if (groups.length > 0) {
    return groups.map(({ state, label, runs }) => (
      <section key={state} aria-label={label}>
        <h3 className="a-day">
          <span className="a-day-label">{label}</span>
          <span className="a-day-date">{runs.length}</span>
        </h3>
        <ul className="ag-runs">
          {runs.map((run) => (
            <AgentRunRow key={`${run.source}:${run.id}`} run={run} now={now} />
          ))}
        </ul>
      </section>
    ));
  }
  if (overview.every(({ status }) => status !== 'ok')) {
    return (
      <AgentsNotice
        title="Žiadny zdroj nie je pripojený"
        text="Agenti sa tu zobrazia, keď bude aspoň jeden zdroj dostupný."
      />
    );
  }
  return (
    <AgentsNotice
      title="Nič nebeží a nič na teba nečaká"
      text="Dokončené a zlyhané behy tu ostávajú dva dni."
    />
  );
}
