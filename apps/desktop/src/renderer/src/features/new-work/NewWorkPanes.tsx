import type { AgentSourceKind } from '@relay/shared';
import { Button } from '@relay/ui';
import { type RefObject, useState } from 'react';
import type { AgentWorkClient } from '../agent-work/agent-work-client';
import { useLauncherClient } from '../launcher/use-launcher-client';
import { AgentPane } from './agent/AgentPane';
import { HiddenAttempt, manageSources } from './HiddenAttempt';
import { closeNewWork } from './open-new-work';
import { SourceTiles } from './source/SourceTiles';
import { useWorkSources } from './source/use-work-sources';
import { rememberChoice, useLastChoice } from './state/last-choice';
import { dismissFailure, isLocked, useNewWorkStore } from './state/new-work-store';
import type { StartedThread } from './thread/start-thread';
import { ThreadPane } from './thread/ThreadPane';
import { WorkFooter } from './WorkFooter';

export interface NewWorkPanesProps {
  readonly client: AgentWorkClient;
  readonly from: AgentSourceKind | null;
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

export function NewWorkPanes({ client, from, shortcut, onStarted }: NewWorkPanesProps) {
  const work = useWorkSources();
  const launcher = useLauncherClient();
  const last = useLastChoice((state) => state.source);
  const attempted = useNewWorkStore((state) => state.attempt?.source ?? null);
  const locked = useNewWorkStore(isLocked);
  const [picked, setPicked] = useState(attempted ?? from);
  const { sources } = work;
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
  const wanted = [attempted, picked, last].filter((source) => source !== null);
  const selected = wanted.find((source) => sources.includes(source)) ?? sources[0];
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
          rememberChoice({ source });
        }}
      />
      {selected !== 't3' ? (
        <AgentPane source={selected} client={client} sources={work} shortcut={shortcut} />
      ) : null}
      {selected === 't3' && launcher !== null ? (
        <ThreadPane client={launcher} shortcut={shortcut} onStarted={onStarted} />
      ) : null}
    </>
  );
}
