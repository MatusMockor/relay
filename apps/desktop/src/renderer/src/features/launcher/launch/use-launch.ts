import type { LauncherChoice, LauncherEarlier, LaunchProjectOption } from '@relay/shared';
import { useEffect, useRef, useState } from 'react';
import { showFailure, showToast } from '../../../state/toast-store';
import type { LauncherClient } from '../launcher-client';
import { errorText } from '../launcher-labels';
import {
  CHOOSING,
  failedLaunch,
  type LaunchPhase,
  type SettledLaunch,
  settledLaunch,
} from './launch-phase';

export interface FrozenLaunch {
  readonly draftId: string;
  readonly choice: LauncherChoice;
  readonly remember: boolean;
  readonly repeat: boolean;
  readonly project: LaunchProjectOption;
}

export interface Launch {
  readonly phase: LaunchPhase;
  readonly start: (request: FrozenLaunch) => void;
  readonly reset: () => void;
}

const announce = ({ news }: SettledLaunch): void => {
  if (news.failed) {
    showFailure(news.text);
    return;
  }
  showToast(news.text);
};

export const useLaunch = (
  client: LauncherClient,
  onEarlier: (draftId: string, earlier: Partial<LauncherEarlier>) => void,
): Launch => {
  const [phase, setPhase] = useState<LaunchPhase>(CHOOSING);
  const visible = useRef(true);
  const running = useRef(false);
  useEffect(() => {
    visible.current = true;
    return () => {
      visible.current = false;
    };
  }, []);
  const settle = (draftId: string, launch: SettledLaunch) => {
    running.current = false;
    if (launch.earlier !== null) {
      onEarlier(draftId, launch.earlier);
    }
    if (!visible.current) {
      announce(launch);
      return;
    }
    setPhase(launch.phase);
  };
  return {
    phase,
    start: ({ project, ...input }) => {
      if (running.current || !visible.current) {
        return;
      }
      running.current = true;
      setPhase({ name: 'launching' });
      void client.launch(input).then(
        (result) => {
          settle(input.draftId, settledLaunch(project, result));
        },
        (error: unknown) => {
          settle(input.draftId, failedLaunch(errorText(error), null));
        },
      );
    },
    reset: () => {
      if (running.current) {
        return;
      }
      setPhase(CHOOSING);
    },
  };
};
