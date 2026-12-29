import { listTimeLabel } from '@relay/client';
import type { AgentRun } from '@relay/shared';
import { cx } from '@relay/ui';
import { useAppContext } from '../../data/hooks/services-context';
import { SOURCE_NAME } from './source-meta';

export interface AgentRunRowProps {
  readonly run: AgentRun;
  readonly now: Date;
}

function RunCells({ run, now }: AgentRunRowProps) {
  const place = [run.project, run.machine].filter((part) => part !== null).join(' · ');
  return (
    <>
      <span className={cx('ag-dot', `ag-dot-${run.state}`)} aria-hidden="true" />
      <span className="who">
        <span className="who-n">{SOURCE_NAME[run.source]}</span>
      </span>
      <span className="line">
        <span className="subj">{run.title}</span>
        {run.detail === null ? null : <span className="snip">{run.detail}</span>}
      </span>
      <span className="ag-meta">
        {place === '' ? null : <span className="ag-place">{place}</span>}
        <time dateTime={run.updatedAt}>{listTimeLabel(run.updatedAt, now)}</time>
      </span>
    </>
  );
}

export function AgentRunRow({ run, now }: AgentRunRowProps) {
  const { platform } = useAppContext();
  const { url } = run;
  if (url === null) {
    return (
      <li className="a-row ag-row">
        <RunCells run={run} now={now} />
      </li>
    );
  }
  return (
    <li>
      <a
        className="a-row ag-row"
        href={url}
        rel="noopener noreferrer"
        title={`Otvoriť v ${SOURCE_NAME[run.source]}`}
        onClick={(event) => {
          event.preventDefault();
          platform.openExternal(url);
        }}
      >
        <RunCells run={run} now={now} />
      </a>
    </li>
  );
}
