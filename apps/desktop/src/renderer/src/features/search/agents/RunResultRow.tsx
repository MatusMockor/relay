import type { AgentRun } from '@relay/shared';
import { SOURCE_NAME } from '../../agents/source-meta';
import { SourceLogo } from '../../connect/SourceLogo';
import { MatchedText } from '../MatchedText';
import { PaletteOption } from '../PaletteOption';
import type { ResultRowProps } from '../result-row-props';
import { searchDateLabel } from '../search-date';
import { RUN_STATE_LABEL } from './run-state-label';

export interface RunResultRowProps extends ResultRowProps {
  readonly run: AgentRun;
}

export function RunResultRow({ run, query, now, ...option }: RunResultRowProps) {
  return (
    <PaletteOption className="spal-row spal-run" {...option}>
      <span className="w spal-from">
        <SourceLogo source={run.source} size={14} />
        {SOURCE_NAME[run.source]}
      </span>
      <span className="l">
        <span className="s">
          <MatchedText text={run.title} query={query} />
        </span>
        {run.detail === null ? null : (
          <span className="n">
            <MatchedText text={run.detail} query={query} />
          </span>
        )}
      </span>
      <span className="d">
        <span className={`spal-srv spal-state-${run.state}`}>{RUN_STATE_LABEL[run.state]}</span>
        {run.project === null ? null : (
          <span className="spal-ws">
            <MatchedText text={run.project} query={query} />
          </span>
        )}
        <time dateTime={run.updatedAt}>{searchDateLabel(run.updatedAt, now)}</time>
      </span>
    </PaletteOption>
  );
}
