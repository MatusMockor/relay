import { listTimeLabel } from '@relay/client';
import type { AgentRun } from '@relay/shared';
import { cx } from '@relay/ui';
import { AgentSourceLogo } from './AgentSourceLogo';
import { isOutdated } from './outdated-runs';
import { RunDot } from './RunDot';
import { runNote } from './run-note';
import { RunNoteText } from './RunNoteText';
import { SOURCE_NAME } from './source-meta';

export interface AgentRunRowProps {
  readonly id: string;
  readonly run: AgentRun;
  readonly now: Date;
  readonly selected: boolean;
  readonly onSelect: (run: AgentRun) => void;
  readonly onOpen: (run: AgentRun) => void;
}

export function AgentRunRow({ id, run, now, selected, onSelect, onOpen }: AgentRunRowProps) {
  const outdated = isOutdated(run);
  return (
    <div
      id={id}
      role="option"
      aria-selected={selected}
      className={cx('a-row ag-row', selected && 'sel', outdated && 'ag-row-old')}
      onClick={() => {
        onSelect(run);
      }}
      onDoubleClick={() => {
        onOpen(run);
      }}
    >
      <RunDot run={run} />
      <span className="who">
        <AgentSourceLogo source={run.source} />
        <span className="who-n">{SOURCE_NAME[run.source]}</span>
      </span>
      <span className="line">
        <span className="subj" title={run.title}>
          {run.title}
        </span>
        {outdated ? <span className="chip">Staršie údaje</span> : null}
        <RunNoteText note={runNote(run, now)} place={run.project} />
      </span>
      <span className="ag-meta">
        {run.project === null ? null : <span className="ag-place">{run.project}</span>}
        <time dateTime={run.updatedAt}>{listTimeLabel(run.updatedAt, now)}</time>
      </span>
    </div>
  );
}
