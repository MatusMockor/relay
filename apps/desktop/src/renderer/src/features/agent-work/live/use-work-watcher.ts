import type { AgentWorkRef } from '@relay/shared';
import { useEffect, useRef, useState } from 'react';
import { useAppContext } from '../../../data/hooks/services-context';
import type { AgentWorkClient } from '../agent-work-client';
import { useSetupMark } from './use-setup-mark';
import { WorkWatcher } from './work-watcher';

export const useWorkWatcher = (client: AgentWorkClient, ref: AgentWorkRef): WorkWatcher => {
  const { now } = useAppContext();
  const [watcher] = useState(() => new WorkWatcher(client, ref, now));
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
      watcher.renew();
    }
  }, [mark, watcher]);
  return watcher;
};
