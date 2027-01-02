import { capitalize } from '@relay/client';
import type { AgentWorkDetail, AgentWorkRef } from '@relay/shared';
import { Button, Icon, Status } from '@relay/ui';
import { useAppContext } from '../../data/hooks/services-context';
import { openAgentWorkOf } from '../../state/folders';
import { useUiStore } from '../../state/ui-store';
import { AgentSourceLogo } from '../agents/AgentSourceLogo';
import { dayAndTime } from '../agents/run-time';
import { RUN_STATE, SOURCE_NAME } from '../agents/source-meta';
import { openNewWork } from '../new-work/open-new-work';
import { CHECKING_TEXT, isChecking } from './live/CheckingState';
import { isGone } from './live/work-problem';
import { isCurrent, type WorkState } from './live/work-state';
import { useWork } from './live/work-store';
import { OtherWork } from './side/OtherWork';
import { WorkAgent } from './side/WorkAgent';
import { WorkOverview } from './side/WorkOverview';

type Fact = readonly [string, string | null];

const factsOf = (detail: AgentWorkDetail, now: Date): readonly Fact[] => {
  const moment = (iso: string) => capitalize(dayAndTime(iso, now));
  return detail.ref.source === 'hermes'
    ? [
        ['Profil', detail.place],
        ['Začiatok', detail.startedAt === null ? null : moment(detail.startedAt)],
      ]
    : [
        ['Firma', detail.place],
        ['Priorita', detail.priority],
        ['Aktualizácia', moment(detail.updatedAt)],
      ];
};

function NewConversation({ profile }: { readonly profile: string }) {
  return (
    <Button
      className="ag-open"
      onClick={() => {
        openNewWork({ source: 'hermes', profile });
      }}
    >
      <Icon name="plus" size={14} />
      Nový rozhovor
    </Button>
  );
}

function OldData({ state }: { readonly state: WorkState }) {
  const now = useAppContext().now?.() ?? new Date();
  const { problem, knownAt } = state;
  if (problem === null || knownAt === null) {
    return isChecking(state) ? <p className="ag-sum-old">{CHECKING_TEXT}</p> : null;
  }
  return (
    <p className="ag-sum-old">
      {`Staršie údaje z posledného čítania, ${dayAndTime(knownAt, now)}.`}
    </p>
  );
}

interface WorkSummaryProps {
  readonly detail: AgentWorkDetail;
  readonly work: WorkState;
}

function WorkSummary({ detail, work }: WorkSummaryProps) {
  const now = useAppContext().now?.() ?? new Date();
  const current = isCurrent(work);
  const { ref, sourceKey, code, state, agent } = detail;
  const { tone, label } = RUN_STATE[state];
  return (
    <section className="ag-sum" aria-label={detail.title}>
      <div className="ag-sum-h">
        <AgentSourceLogo source={ref.source} size={18} />
        <b>{code ?? SOURCE_NAME[ref.source]}</b>
        <Status tone={current ? tone : 'off'} label={label} />
      </div>
      <OldData state={work} />
      <dl className="ag-facts">
        {factsOf(detail, now).map(([term, value]) =>
          value === null ? null : (
            <div key={term}>
              <dt>{term}</dt>
              <dd>{value}</dd>
            </div>
          ),
        )}
      </dl>
      {ref.source === 'hermes' ? <NewConversation profile={ref.profile} /> : null}
      {agent === null || ref.source === 'hermes' ? null : (
        <WorkAgent
          key={`${agent.id}:${agent.state}`}
          work={ref}
          sourceKey={sourceKey}
          agent={agent}
          blocked={!current}
        />
      )}
    </section>
  );
}

function OpenWorkSide({ work }: { readonly work: AgentWorkRef }) {
  const state = useWork(work);
  const { detail, problem } = state;
  return (
    <div className="ag-detail">
      {detail === null || isGone(problem) ? (
        <section className="ag-sum">
          <p>{problem === null ? 'Detail sa ukáže, keď sa načíta.' : problem.message}</p>
          {work.source === 'hermes' ? <NewConversation profile={work.profile} /> : null}
        </section>
      ) : (
        <>
          <WorkSummary detail={detail} work={state} />
          <WorkOverview detail={detail} />
        </>
      )}
      <OtherWork work={work} />
    </div>
  );
}

export function AgentWorkSide() {
  const work = useUiStore((state) => openAgentWorkOf(state.folder));
  return work === null ? null : <OpenWorkSide work={work} />;
}
