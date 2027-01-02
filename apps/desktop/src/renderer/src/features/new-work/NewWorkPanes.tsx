import { Button } from '@relay/ui';
import { type RefObject, useEffect, useState } from 'react';
import type { AgentWorkClient } from '../agent-work/agent-work-client';
import { useLauncherClient } from '../launcher/use-launcher-client';
import { AgentPane } from './agent/AgentPane';
import { HiddenAttempt, manageSources } from './HiddenAttempt';
import { closeNewWork, type NewWorkRequest } from './open-new-work';
import { SourceTiles } from './source/SourceTiles';
import { useWorkSources } from './source/use-work-sources';
import { rememberChoice, useLastChoice } from './state/last-choice';
import { dismissFailure, isLocked, useNewWorkStore } from './state/new-work-store';
import type { StartedThread } from './thread/start-thread';
import { ThreadPane } from './thread/ThreadPane';
import { WorkFooter } from './WorkFooter';

export interface NewWorkPanesProps {
  readonly client: AgentWorkClient;
  readonly request: NewWorkRequest;
  readonly shortcut: RefObject<(() => void) | null>;
  readonly onStarted: (thread: StartedThread) => void;
}

function NoSources() {
  return (
    <>
      <p className="lch-lead">
        Hermes, Paperclip aj T3 Code sú skryté. Zobraz aspoň jeden zdroj a môžeš mu zadať prácu.
      </p>
      <WorkFooter onCancel={closeNewWork}>
        <Button variant="primary" onClick={manageSources}>
          Spravovať zdroje
        </Button>
      </WorkFooter>
    </>
  );
}

export function NewWorkPanes({ client, request, shortcut, onStarted }: NewWorkPanesProps) {
  const work = useWorkSources();
  const launcher = useLauncherClient();
  const last = useLastChoice((state) => state.source);
  const attempted = useNewWorkStore((state) => state.attempt?.source ?? null);
  const locked = useNewWorkStore(isLocked);
  const [picked, setPicked] = useState(attempted ?? request.source);
  const [asked, setAsked] = useState<NewWorkRequest | null>(request);
  const { sources } = work;
  const wanted = [attempted, picked, last].filter((source) => source !== null);
  const selected = wanted.find((source) => sources?.includes(source)) ?? sources?.[0];
  useEffect(() => {
    if (selected !== undefined && selected !== last) {
      rememberChoice({ source: selected });
    }
  }, [selected, last]);
  if (sources === null) {
    return (
      <p className="lch-lead" role="status">
        Načítavam zdroje…
      </p>
    );
  }
  if (attempted !== null && !sources.includes(attempted)) {
    return <HiddenAttempt source={attempted} />;
  }
  if (selected === undefined) {
    return <NoSources />;
  }
  return (
    <>
      <SourceTiles
        sources={sources}
        availability={work.availability}
        value={selected}
        disabled={locked}
        onChange={(source) => {
          dismissFailure();
          setPicked(source);
        }}
      />
      {selected !== 't3' ? (
        <AgentPane
          source={selected}
          client={client}
          sources={work}
          asked={asked}
          shortcut={shortcut}
          onChosen={() => {
            setAsked(null);
          }}
        />
      ) : null}
      {selected === 't3' && launcher !== null ? (
        <ThreadPane client={launcher} shortcut={shortcut} onStarted={onStarted} />
      ) : null}
    </>
  );
}
