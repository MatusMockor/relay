import type { AgentWorkRef } from '@relay/shared';
import { useEffect, useRef, useState } from 'react';
import { useAgentSetupQuery } from '../../agents/use-agent-setup-query';
import { useAgentOverviewClient } from '../../agents/use-agent-overview';
import type { AgentWorkClient } from '../agent-work-client';
import { WorkWatcher } from './work-watcher';

const useSetupMark = (source: AgentWorkRef['source']): string | null => {
  const { data } = useAgentSetupQuery(useAgentOverviewClient());
  if (data === undefined) {
    return null;
  }
  const signIn = source === 'hermes' ? data.signIn.hermes.status : null;
  return JSON.stringify([data.config[source], signIn]);
};

export const useWorkWatcher = (client: AgentWorkClient, ref: AgentWorkRef): WorkWatcher => {
  const [watcher] = useState(() => new WorkWatcher(client, ref));
  const mark = useSetupMark(ref.source);
  const known = useRef(mark);
  useEffect(() => {
    watcher.start();
    return () => {
      watcher.stop();
    };
  }, [watcher]);
  useEffect(() => {
    const before = known.current;
    known.current = mark;
    if (before !== null && mark !== null && before !== mark) {
      watcher.restart();
    }
  }, [mark, watcher]);
  return watcher;
};
