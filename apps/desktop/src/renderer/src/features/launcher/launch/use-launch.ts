import type { LauncherChoice, LauncherFailure, LauncherLaunchResult } from '@relay/shared';
import { useEffect, useRef, useState } from 'react';
import { showFailure, showToast } from '../../../state/toast-store';
import type { LauncherClient } from '../launcher-client';
import { errorText, launchFailureText, startedText } from '../launcher-labels';

export interface FrozenLaunch {
  readonly draftId: string;
  readonly choice: LauncherChoice;
  readonly remember: boolean;
  readonly projectTitle: string;
}

export type LaunchPhase =
  | { readonly name: 'choosing' }
  | { readonly name: 'launching'; readonly request: FrozenLaunch }
  | {
      readonly name: 'failed';
      readonly request: FrozenLaunch;
      readonly text: string;
      readonly reason: LauncherFailure['reason'] | null;
      readonly locked: boolean;
    }
  | {
      readonly name: 'started';
      readonly request: FrozenLaunch;
      readonly url: string;
      readonly choiceSaved: boolean;
    };

type SettledPhase = Extract<LaunchPhase, { readonly name: 'failed' | 'started' }>;

export interface Launch {
  readonly phase: LaunchPhase;
  readonly start: (request: FrozenLaunch) => void;
  readonly reset: () => void;
}

const CHOOSING: LaunchPhase = { name: 'choosing' };

const settledPhase = (
  request: FrozenLaunch,
  { outcome, choiceSaved, choiceLocked }: LauncherLaunchResult,
): SettledPhase =>
  outcome.status === 'started'
    ? { name: 'started', request, url: outcome.url, choiceSaved }
    : {
        name: 'failed',
        request,
        text: launchFailureText(outcome),
        reason: outcome.reason,
        locked: choiceLocked,
      };

const announce = (phase: SettledPhase): void => {
  if (phase.name === 'started') {
    showToast(startedText(phase.request.projectTitle));
    return;
  }
  showFailure(phase.text);
};

export const useLaunch = (client: LauncherClient): Launch => {
  const [phase, setPhase] = useState<LaunchPhase>(CHOOSING);
  const visible = useRef(true);
  const running = useRef(false);
  useEffect(() => {
    visible.current = true;
    return () => {
      visible.current = false;
    };
  }, []);
  const settle = (next: SettledPhase) => {
    running.current = false;
    if (!visible.current) {
      announce(next);
      return;
    }
    setPhase(next);
  };
  return {
    phase,
    start: (request) => {
      if (running.current) {
        return;
      }
      running.current = true;
      setPhase({ name: 'launching', request });
      const { draftId, choice, remember } = request;
      void client.launch({ draftId, choice, remember }).then(
        (result) => {
          settle(settledPhase(request, result));
        },
        (error: unknown) => {
          settle({ name: 'failed', request, text: errorText(error), reason: null, locked: true });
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
