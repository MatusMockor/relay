import { SOURCE_NAME } from '../../agents/source-meta';
import { runStatus } from '../../agents/run-words';
import { SourceLogo } from '../../connect/SourceLogo';
import { MatchedText } from '../MatchedText';
import { PaletteOption } from '../PaletteOption';
import type { ResultRowProps } from '../result-row-props';
import { searchDateLabel } from '../search-date';
import type { WorkMatch } from './work-matches';

export interface WorkResultRowProps extends ResultRowProps {
  readonly match: WorkMatch;
}

const joined = (...parts: readonly (string | null)[]): string | null =>
  parts.filter((part) => part !== null && part !== '').join(' · ') || null;

const factsOf = (match: WorkMatch) => {
  if (match.kind === 'run') {
    const { run, code, file } = match;
    const { source, title, project, updatedAt, state, ending, agent, detail } = run;
    const note = joined(file ?? detail, agent);
    return { source, title, code, note, place: project, at: updatedAt, state, ending };
  }
  const { hit, file } = match;
  const { ref, title, code, place, at, state } = hit;
  return { source: ref.source, title, code, note: file, place, at, state, ending: null };
};

export function WorkResultRow({ match, query, now, ...option }: WorkResultRowProps) {
  const { source, title, code, note, place, at, state, ending } = factsOf(match);
  return (
    <PaletteOption className="spal-row spal-run" {...option}>
      <span className="w spal-from">
        <SourceLogo source={source} size={14} />
        {SOURCE_NAME[source]}
      </span>
      <span className="l">
        <span className="s">
          <MatchedText text={title} query={query} />
        </span>
        {code === null ? null : (
          <span className="spal-code">
            <MatchedText text={code} query={query} />
          </span>
        )}
        {note === null ? null : (
          <span className="n">
            <MatchedText text={note} query={query} />
          </span>
        )}
      </span>
      <span className="d">
        {state === null ? null : (
          <span className={`spal-srv spal-state-${state}`}>{runStatus(state, ending).label}</span>
        )}
        {place === null ? null : (
          <span className="spal-ws">
            <MatchedText text={place} query={query} />
          </span>
        )}
        {at === null ? null : <time dateTime={at}>{searchDateLabel(at, now)}</time>}
      </span>
    </PaletteOption>
  );
}
