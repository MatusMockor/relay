import type { AgentRun } from '@relay/shared';
import { Button, Status } from '@relay/ui';
import { AgentSourceLogo } from './AgentSourceLogo';
import { OpenRunLabel } from './OpenRunLabel';
import { dayAndTime } from './run-time';
import { PostponeActions } from './postponed/PostponeActions';
import { runFacts, runStory } from './run-facts';
import { runKeyOf } from './run-key';
import { runStatus } from './run-words';
import { SOURCE_NAME } from './source-meta';
import { NO_LINK_TEXT } from './use-open-run';

export interface AgentRunSummaryProps {
  readonly run: AgentRun;
  readonly now: Date;
  readonly onOpen: (run: AgentRun) => void;
}

export function AgentRunSummary({ run, now, onOpen }: AgentRunSummaryProps) {
  const name = SOURCE_NAME[run.source];
  const { tone, label } = runStatus(run.state, run.ending);
  return (
    <section className="ag-sum" aria-label={run.title}>
      <div className="ag-sum-h">
        <AgentSourceLogo source={run.source} size={18} />
        <b>{name}</b>
        <Status tone={tone} label={label} />
      </div>
      <h2>{run.title}</h2>
      {runStory(run, now).map((text) => (
        <p key={text} className="ag-sum-d">
          {text}
        </p>
      ))}
      {run.outdatedSince === undefined ? null : (
        <p className="ag-sum-old">
          {`Staršie údaje z posledného čítania, ${dayAndTime(run.outdatedSince, now)}.`}
        </p>
      )}
      <dl className="ag-facts">
        {runFacts(run, now).map(([term, value]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {run.work === null && run.url === null ? (
        <p className="ag-sum-d">{`${NO_LINK_TEXT} Nájdeš ju priamo v aplikácii ${name}.`}</p>
      ) : (
        <Button
          variant="primary"
          className="ag-open"
          onClick={() => {
            onOpen(run);
          }}
        >
          <OpenRunLabel run={run} />
        </Button>
      )}
      <PostponeActions key={runKeyOf(run)} run={run} />
    </section>
  );
}
