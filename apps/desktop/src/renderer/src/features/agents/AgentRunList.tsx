import type { AgentRun } from '@relay/shared';
import { useId, useRef } from 'react';
import { useActiveOptionScroll } from '../search/use-active-option-scroll';
import { AgentRunRow } from './AgentRunRow';
import type { AgentRunGroup } from './run-groups';
import { runKeyOf } from './run-key';
import { PostponedToggle } from './postponed/PostponedToggle';
import { SeriesButton } from './SeriesButton';
import { useRowKeptInView } from './use-row-kept-in-view';

export interface AgentRunListProps {
  readonly groups: readonly AgentRunGroup[];
  readonly selected: AgentRun | null;
  readonly postponed: number;
  readonly now: Date;
  readonly onSelect: (run: AgentRun) => void;
  readonly onOpen: (run: AgentRun) => void;
}

function GroupTitle({ label, count }: { readonly label: string; readonly count: number }) {
  return (
    <span aria-hidden="true">
      {label}
      <small>{count}</small>
    </span>
  );
}

export function AgentRunList(props: AgentRunListProps) {
  const { groups, selected, postponed, now, onSelect, onOpen } = props;
  const box = useRef<HTMLDivElement>(null);
  const listId = useId();
  const rowId = (run: AgentRun) => `${listId}-${runKeyOf(run)}`;
  const activeId = selected === null ? undefined : rowId(selected);
  useActiveOptionScroll(activeId);
  useRowKeptInView(box, activeId);
  return (
    <div ref={box} className="a-list ag-runs">
      <div role="listbox" aria-label="Úlohy agentov" aria-activedescendant={activeId} tabIndex={0}>
        {groups.map(({ state, label, runs }) => (
          <div key={state} role="group" aria-label={label}>
            <div className="nx-head" role="presentation">
              {state === 'postponed' ? (
                <PostponedToggle count={postponed} />
              ) : (
                <GroupTitle label={label} count={runs.length} />
              )}
              {state === 'needsMe' ? <SeriesButton runs={runs} /> : null}
            </div>
            {runs.map((run) => (
              <AgentRunRow
                key={runKeyOf(run)}
                id={rowId(run)}
                run={run}
                now={now}
                selected={run === selected}
                onSelect={onSelect}
                onOpen={onOpen}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
