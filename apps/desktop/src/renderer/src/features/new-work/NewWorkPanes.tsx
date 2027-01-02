import { Button } from '@relay/ui';
import { type RefObject, useEffect, useState } from 'react';
import type { AgentWorkClient } from '../agent-work/agent-work-client';
import { useLauncherClient } from '../launcher/use-launcher-client';
import { AgentPane } from './agent/AgentPane';
import { HiddenAttempt, manageSources } from './HiddenAttempt';
import { closeNewWork, namesSomebody, type NewWorkRequest } from './open-new-work';
import { SourceTiles } from './source/SourceTiles';
import { useWorkSources } from './source/use-work-sources';
import { rememberChoice, useLastChoice } from './state/last-choice';
import { dismissFailure, hasDraft, isLocked, useNewWorkStore } from './state/new-work-store';
import type { StartedThread } from './thread/start-thread';
import { ThreadPane } from './thread/ThreadPane';
import { UnplacedDraft } from './UnplacedDraft';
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
  const drafted = useNewWorkStore(hasDraft);
  const [picked, setPicked] = useState(() => {
    const kept = drafted && !namesSomebody(request) ? last : null;
    return attempted ?? kept ?? request.source;
  });
  const [asking, setAsking] = useState(false);
  const { sources } = work;
  const wanted = attempted ?? picked ?? last;
  const hidden = wanted !== null && sources?.includes(wanted) === false ? wanted : null;
  const unplaced = drafted || asking ? hidden : null;
  const placed = hidden === null ? (wanted ?? sources?.[0]) : sources?.[0];
  const selected = unplaced === null ? placed : undefined;
  useEffect(() => {
    if (sources !== null && selected !== undefined && selected !== last) {
      rememberChoice({ source: selected });
    }
  }, [sources, selected, last]);
  useEffect(() => {
    setAsking(unplaced !== null);
  }, [unplaced]);
  useEffect(() => {
    if (sources !== null && selected !== undefined) {
      setPicked((current) => (current !== null && sources.includes(current) ? current : selected));
    }
  }, [sources, selected]);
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
  if (sources.length === 0) {
    return <NoSources />;
  }
  return (
    <>
      <SourceTiles
        sources={sources}
        availability={work.availability}
        value={selected ?? null}
        disabled={locked}
        onChange={(source) => {
          dismissFailure();
          setPicked(source);
        }}
      />
      {unplaced === null ? null : <UnplacedDraft source={unplaced} />}
      {selected !== undefined && selected !== 't3' ? (
        <AgentPane source={selected} client={client} sources={work} shortcut={shortcut} />
      ) : null}
      {selected === 't3' && launcher !== null ? (
        <ThreadPane client={launcher} shortcut={shortcut} onStarted={onStarted} />
      ) : null}
    </>
  );
}
