import { Icon, Button } from '@relay/ui';
import { SOURCE_NAME } from '../agents/source-meta';
import { SourceLogo } from '../connect/SourceLogo';
import type { RunItem } from './next-item';
import { PROJECT_LABEL, RUN_STATE, updateLabel } from './next-labels';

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
  ['Aktualizácia', updateLabel(run.updatedAt, now)],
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
      <dl className="nx-facts">
        {factsOf(item, now).map(([term, value]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {run.url === null ? (
        <p className="nx-quiet">{`Úloha nemá odkaz. Nájdeš ju v aplikácii ${name}.`}</p>
      ) : (
        <div className="nx-acts">
          <Button variant="primary" onClick={onOpen}>
            <Icon name="external" size={14} />
            {`Otvoriť v ${name}`}
          </Button>
        </div>
      )}
    </>
  );
}
