import { capitalize } from '@relay/client';
import type { AgentRun } from '@relay/shared';
import { Button, Icon, Status } from '@relay/ui';
import { AgentSourceLogo } from './AgentSourceLogo';
import { dayAndTime } from './run-time';
import { PROJECT_LABEL, RUN_STATE, SOURCE_NAME } from './source-meta';
import { NO_LINK_TEXT } from './use-open-run';

export interface AgentRunSummaryProps {
  readonly run: AgentRun;
  readonly outdatedSince: string | null;
  readonly now: Date;
  readonly onOpen: (run: AgentRun) => void;
}

const factsOf = (run: AgentRun, now: Date): readonly (readonly [string, string])[] =>
  (
    [
      [PROJECT_LABEL[run.source], run.project],
      ['Stroj', run.machine],
      ['Aktualizácia', capitalize(dayAndTime(run.updatedAt, now))],
    ] as const
  ).flatMap(([label, value]) => (value === null ? [] : [[label, value] as const]));

export function AgentRunSummary({ run, outdatedSince, now, onOpen }: AgentRunSummaryProps) {
  const name = SOURCE_NAME[run.source];
  const { tone, label } = RUN_STATE[run.state];
  return (
    <section className="ag-sum" aria-label={run.title}>
      <div className="ag-sum-h">
        <AgentSourceLogo source={run.source} size={18} />
        <b>{name}</b>
        <Status tone={tone} label={label} />
      </div>
      <h2>{run.title}</h2>
      {run.detail === null ? null : <p className="ag-sum-d">{run.detail}</p>}
      {outdatedSince === null ? null : (
        <p className="ag-sum-old">
          {`${name} teraz neodpovedá. Údaje sú z posledného čítania, ${dayAndTime(outdatedSince, now)}.`}
        </p>
      )}
      <dl className="ag-facts">
        {factsOf(run, now).map(([term, value]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {run.url === null ? (
        <p className="ag-sum-d">{`${NO_LINK_TEXT} Nájdeš ju priamo v aplikácii ${name}.`}</p>
      ) : (
        <Button
          variant="primary"
          className="ag-open"
          onClick={() => {
            onOpen(run);
          }}
        >
          <Icon name="external" size={14} />
          {`Otvoriť v ${name}`}
        </Button>
      )}
    </section>
  );
}
