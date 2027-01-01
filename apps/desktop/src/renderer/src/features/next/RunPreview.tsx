import { capitalize } from '@relay/client';
import { Button } from '@relay/ui';
import { OpenRunLabel } from '../agents/OpenRunLabel';
import { dayAndTime } from '../agents/run-time';
import { PROJECT_LABEL, SOURCE_NAME } from '../agents/source-meta';
import { SourceLogo } from '../connect/SourceLogo';
import type { RunItem } from './next-item';
import { OUTDATED_LABEL, RUN_STATE } from './next-labels';

export interface RunPreviewProps {
  readonly item: RunItem;
  readonly now: Date;
  readonly onOpen: () => void;
}

const factsOf = (
  { run, fromDiscord }: RunItem,
  now: Date,
): readonly (readonly [string, string])[] => [
  ...(run.project === null ? [] : [[PROJECT_LABEL[run.source], run.project] as const]),
  ...(run.machine === null ? [] : [['Stroj', run.machine] as const]),
  ...(fromDiscord ? [['Pôvod', 'Kontrola z Discordu'] as const] : []),
  ['Aktualizácia', capitalize(dayAndTime(run.updatedAt, now))],
];

export function RunPreview({ item, now, onOpen }: RunPreviewProps) {
  const { run } = item;
  const name = SOURCE_NAME[run.source];
  const { tone, label } = RUN_STATE[run.state];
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
      {run.detail === null ? null : <p className="nx-detail">{run.detail}</p>}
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
    </>
  );
}
