import type { AgentWorkRef } from '@relay/shared';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAppContext } from '../../../data/hooks/services-context';
import type { AgentWorkClient } from '../agent-work-client';
import { isOtherSetup, useSetupMark } from './use-setup-mark';
import { useTimesForgotten } from './work-store';
import { WorkWatcher } from './work-watcher';

export const useWorkWatcher = (client: AgentWorkClient, ref: AgentWorkRef): WorkWatcher => {
  const { now } = useAppContext();
  const [watcher] = useState(() => new WorkWatcher(client, ref, now));
  const mark = useSetupMark(ref.source);
  const known = useRef(mark);
  const forgotten = useTimesForgotten(ref);
  useLayoutEffect(() => {
    watcher.open();
  }, [watcher]);
  useEffect(() => {
    watcher.start();
    return () => {
      watcher.stop();
    };
  }, [watcher]);
  useEffect(() => {
    const before = known.current;
    known.current = mark;
    if (before === null || mark === null || isOtherSetup(before, mark)) {
      return;
    }
    if (before.signIn !== mark.signIn) {
      watcher.renew();
    }
  }, [mark, watcher]);
  useLayoutEffect(() => {
    if (forgotten > 0) {
      watcher.startOver();
    }
  }, [forgotten, watcher]);
  return watcher;
};
