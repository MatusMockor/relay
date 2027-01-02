import { type AgentWorkDetail, type AgentWorkRef, agentWorkKeyOf } from '@relay/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useUiStore } from '../../state/ui-store';
import { AgentsNotice } from '../agents/AgentsNotice';
import { MessengerLoading } from '../messenger/MessengerState';
import type { AgentWorkClient } from './agent-work-client';
import { useWorkComposer } from './composer/work-composer-store';
import { WorkComposer } from './composer/WorkComposer';
import { WorkDocumentPane } from './document/WorkDocumentPane';
import { WorkFeed } from './feed/WorkFeed';
import { CheckingState } from './live/CheckingState';
import { useWorkWatcher } from './live/use-work-watcher';
import { isGone, problemTitle } from './live/work-problem';
import { isCurrent, type WorkState } from './live/work-state';
import { useWork } from './live/work-store';
import { useFocusWhenLost } from './open/use-focus-when-lost';
import { useRunSelection } from './open/use-run-selection';
import { watchPresses } from './press/press-clock';
import { SettledPresses } from './press/SettledPresses';
import { forgetFailedDecisions } from './requests/decision-store';
import { WorkRequests } from './requests/WorkRequests';
import { RetryBar } from './retry/RetryBar';
import { useKeptRetry } from './retry/use-kept-retry';
import { useWorkRun } from './runs/use-work-runs';
import { hasArrived } from './series/show-run';
import { WorkSeriesBar } from './series/WorkSeriesBar';
import { WorkOverviewLine } from './side/WorkOverviewLine';
import { SOURCE_WORDS } from './source-words';
import { OpenedWorkContext, useOpenedWork } from './work-context';
import { ProblemAction, WorkTrouble } from './WorkTrouble';

const placeOf = ({ ref, place }: AgentWorkDetail): string | null =>
  ref.source === 'hermes' && place !== null ? `Profil ${place}` : null;

function WorkHead({ state }: { readonly state: WorkState }) {
  const { detail } = state;
  const { work } = useOpenedWork();
  const run = useWorkRun(work);
  const title = detail?.title ?? run?.title ?? SOURCE_WORDS[work.source].work;
  const place = detail === null ? null : placeOf(detail);
  return (
    <header className="cm-head">
      <h2 title={title}>{title}</h2>
      {place === null ? null : <p className="cm-topic">{place}</p>}
      <CheckingState state={state} />
    </header>
  );
}

function WorkContent(state: WorkState) {
  const { detail, problem, earlier, fresh } = state;
  const { work, watcher } = useOpenedWork();
  const retry = () => {
    watcher.restart();
  };
  if (problem !== null && (detail === null || isGone(problem))) {
    return (
      <AgentsNotice alert title={problemTitle(problem, work.source)} text={problem.message}>
        <ProblemAction problem={problem} source={work.source} onRetry={retry} />
      </AgentsNotice>
    );
  }
  if (detail === null) {
    return <MessengerLoading label="Načítavam…" />;
  }
  return (
    <>
      {problem === null ? null : (
        <WorkTrouble problem={problem} source={work.source} onRetry={retry} />
      )}
      <WorkOverviewLine detail={detail} />
      {detail.entries.length === 0 && !detail.working ? (
        <p className="aw-empty">Zatiaľ tu nie je žiadna správa.</p>
      ) : (
        <WorkFeed detail={detail} earlier={earlier} fresh={fresh} />
      )}
    </>
  );
}

interface WorkActsProps {
  readonly state: WorkState;
  readonly reading: boolean;
}

function WorkActs({ state, reading }: WorkActsProps) {
  const { detail, problem, fresh } = state;
  const { work } = useOpenedWork();
  const writing = useWorkComposer(work).note !== null;
  useKeptRetry(state);
  if (detail === null || isGone(problem)) {
    return null;
  }
  const blocked = !isCurrent(state);
  const { requests, retry, sourceKey } = detail;
  return (
    <>
      <WorkRequests requests={requests} blocked={blocked} />
      {retry === null || problem !== null ? null : (
        <div className="aw-bars">
          <RetryBar key={retry.key} sourceKey={sourceKey} retry={retry} blocked={blocked} />
        </div>
      )}
      <div className="aw-write" hidden={reading && !writing}>
        <WorkComposer detail={detail} problem={problem} fresh={fresh} />
      </div>
    </>
  );
}

export interface OpenedWorkViewProps {
  readonly work: AgentWorkRef;
  readonly client: AgentWorkClient;
}

export function OpenedWorkView({ work, client }: OpenedWorkViewProps) {
  const watcher = useWorkWatcher(client, work);
  const state = useWork(work);
  const wanted = useUiStore(({ workDocument }) => workDocument);
  const documentKey = isGone(state.problem) ? null : wanted;
  const section = useRef<HTMLElement>(null);
  const opened = useMemo(() => ({ work, client, watcher }), [client, watcher, work]);
  const workKey = agentWorkKeyOf(work);
  const [arrived] = useState(() => hasArrived(work));
  useEffect(watchPresses, []);
  useEffect(
    () => () => {
      forgetFailedDecisions(workKey);
    },
    [workKey],
  );
  useRunSelection(work);
  const requestMark = state.detail?.requests.map(({ id }) => id).join('\n') ?? null;
  useFocusWhenLost(section, requestMark);
  return (
    <OpenedWorkContext value={opened}>
      <div className="cm-view">
        <section
          ref={section}
          className="cm-conv aw-conv"
          tabIndex={-1}
          aria-label={SOURCE_WORDS[work.source].work}
        >
          <WorkSeriesBar />
          <div className="aw-stage">
            <div className="aw-read" inert={documentKey !== null}>
              <WorkHead state={state} />
              <WorkContent {...state} />
            </div>
            {documentKey === null ? null : (
              <WorkDocumentPane key={documentKey} documentKey={documentKey} />
            )}
          </div>
          <SettledPresses mark={isCurrent(state) ? workKey : null} arrived={arrived}>
            <WorkActs state={state} reading={documentKey !== null} />
          </SettledPresses>
        </section>
      </div>
    </OpenedWorkContext>
  );
}
