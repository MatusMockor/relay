import type { AgentOverview, AgentRun } from '@relay/shared';
import { useId } from 'react';
import { useActiveOptionScroll } from '../search/use-active-option-scroll';
import { AgentRunRow } from './AgentRunRow';
import { outdatedSince } from './outdated-runs';
import type { AgentRunGroup } from './run-groups';
import { runKeyOf } from './run-key';

export interface AgentRunListProps {
  readonly overview: AgentOverview;
  readonly groups: readonly AgentRunGroup[];
  readonly selected: AgentRun | null;
  readonly now: Date;
  readonly onSelect: (run: AgentRun) => void;
  readonly onOpen: (run: AgentRun) => void;
}

export function AgentRunList({
  overview,
  groups,
  selected,
  now,
  onSelect,
  onOpen,
}: AgentRunListProps) {
  const listId = useId();
  const rowId = (run: AgentRun) => `${listId}-${runKeyOf(run)}`;
  const activeId = selected === null ? undefined : rowId(selected);
  useActiveOptionScroll(activeId);
  return (
    <div
      className="a-list ag-runs"
      role="listbox"
      aria-label="Úlohy agentov"
      aria-activedescendant={activeId}
      tabIndex={0}
    >
      {groups.map(({ state, label, runs }) => (
        <div key={state} role="group" aria-label={label}>
          <div className="a-day" aria-hidden="true">
            <span className="a-day-label">{label}</span>
            <span className="a-day-date">{runs.length}</span>
          </div>
          {runs.map((run) => (
            <AgentRunRow
              key={runKeyOf(run)}
              id={rowId(run)}
              run={run}
              now={now}
              selected={run === selected}
              outdated={outdatedSince(overview, run.source) !== null}
              onSelect={onSelect}
              onOpen={onOpen}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
