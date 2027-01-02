import { Button } from '@relay/ui';
import { OpenRunLabel } from '../agents/OpenRunLabel';
import { dayAndTime } from '../agents/run-time';
import { PostponeActions } from '../agents/postponed/PostponeActions';
import { type RunFact, runFacts, runStory } from '../agents/run-facts';
import { runStatus } from '../agents/run-words';
import { SOURCE_NAME } from '../agents/source-meta';
import { SourceLogo } from '../connect/SourceLogo';
import type { RunItem } from './next-item';
import { OUTDATED_LABEL } from './next-labels';

export interface RunPreviewProps {
  readonly item: RunItem;
  readonly now: Date;
  readonly onOpen: () => void;
}

const factsOf = ({ run, fromDiscord }: RunItem, now: Date): readonly RunFact[] => [
  ...(fromDiscord ? [['Pôvod', 'Kontrola z Discordu'] as const] : []),
  ...runFacts(run, now),
];

export function RunPreview({ item, now, onOpen }: RunPreviewProps) {
  const { run } = item;
  const name = SOURCE_NAME[run.source];
  const { tone, label } = runStatus(run.state, run.ending);
  return (
    <>
      <div className="nx-origin">
        <SourceLogo source={run.source} size={20} />
        <b>{name}</b>
        <span className={`nx-state nx-state-${tone}`}>
          <i aria-hidden="true" />
          {label}
        </span>
      </div>
      <h2>{run.title}</h2>
      {runStory(run, now).map((text) => (
        <p key={text} className="nx-detail">
          {text}
        </p>
      ))}
      {run.outdatedSince === undefined ? null : (
        <p className="nx-quiet">
          {`${OUTDATED_LABEL} z posledného čítania, ${dayAndTime(run.outdatedSince, now)}.`}
        </p>
      )}
      <dl className="nx-facts">
        {factsOf(item, now).map(([term, value]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {run.work === null && run.url === null ? (
        <p className="nx-quiet">{`Úloha nemá odkaz. Nájdeš ju v aplikácii ${name}.`}</p>
      ) : (
        <div className="nx-acts">
          <Button variant="primary" onClick={onOpen}>
            <OpenRunLabel run={run} />
          </Button>
        </div>
      )}
      <PostponeActions run={run} />
    </>
  );
}
