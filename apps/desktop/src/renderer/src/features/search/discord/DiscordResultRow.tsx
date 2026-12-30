import type { DiscordCheck } from '@relay/shared';
import { MatchedText } from '../MatchedText';
import { PaletteOption } from '../PaletteOption';
import type { ResultRowProps } from '../result-row-props';
import { searchDateLabel } from '../search-date';
import { checkTitle, type DiscordHit } from './discord-matches';

export interface DiscordResultRowProps extends ResultRowProps {
  readonly hit: DiscordHit;
}

const placeOf = ({ channelName, project }: DiscordCheck): string =>
  [channelName === null ? null : `#${channelName}`, project]
    .filter((part) => part !== null)
    .join(' · ');

function CheckCells({
  check,
  query,
  now,
}: Pick<ResultRowProps, 'query' | 'now'> & { readonly check: DiscordCheck }) {
  return (
    <>
      <span className="w">Kontrola</span>
      <span className="l">
        <span className="s">
          <MatchedText text={checkTitle(check)} query={query} />
        </span>
        <span className="n">
          <MatchedText text={placeOf(check)} query={query} />
        </span>
      </span>
      <span className="d">
        {check.outcome.status === 'failed' ? (
          <span className="spal-srv spal-state-failed">Nespustená</span>
        ) : null}
        <time dateTime={check.startedAt}>{searchDateLabel(check.startedAt, now)}</time>
      </span>
    </>
  );
}

export function DiscordResultRow({ hit, query, now, ...option }: DiscordResultRowProps) {
  return (
    <PaletteOption className="spal-row" {...option}>
      {hit.kind === 'check' ? (
        <CheckCells check={hit.check} query={query} now={now} />
      ) : (
        <>
          <span className="w">Skratka</span>
          <span className="l">
            <span className="s">
              <MatchedText text={hit.shortcut.label} query={query} />
            </span>
          </span>
          <span className="d" />
        </>
      )}
    </PaletteOption>
  );
}
