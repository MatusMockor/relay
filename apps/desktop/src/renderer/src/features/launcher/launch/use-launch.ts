import type {
  LauncherChoice,
  LauncherFailure,
  LauncherLaunchResult,
  LauncherOutcome,
} from '@relay/shared';
import { useEffect, useRef, useState } from 'react';
import { showFailure, showToast } from '../../../state/toast-store';
import type { LauncherClient } from '../launcher-client';
import {
  ALREADY_RUNNING_TEXT,
  errorText,
  launchFailureText,
  startedText,
} from '../launcher-labels';

export interface FrozenLaunch {
  readonly draftId: string;
  readonly choice: LauncherChoice;
  readonly remember: boolean;
  readonly repeat: boolean;
  readonly projectTitle: string;
}

export type LaunchPhase =
  | { readonly name: 'choosing' }
  | { readonly name: 'launching' }
  | {
      readonly name: 'failed';
      readonly text: string;
      readonly reason: LauncherFailure['reason'] | null;
    }
  | {
      readonly name: 'started';
      readonly text: string;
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
  { projectTitle }: FrozenLaunch,
  { outcome, choiceSaved }: LauncherLaunchResult,
): SettledPhase => {
  if (outcome.status === 'failed') {
    return { name: 'failed', text: launchFailureText(outcome), reason: outcome.reason };
  }
  const { url } = outcome;
  return outcome.isEarlier === true
    ? { name: 'started', text: ALREADY_RUNNING_TEXT, url, choiceSaved: true }
    : { name: 'started', text: startedText(projectTitle), url, choiceSaved };
};

const announce = (phase: SettledPhase): void => {
  if (phase.name === 'started') {
    showToast(phase.text);
    return;
  }
  showFailure(phase.text);
};

export const useLaunch = (
  client: LauncherClient,
  onUnsettled: (draftId: string, outcome: LauncherOutcome) => void,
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
  const settle = (next: SettledPhase) => {
    running.current = false;
    if (!visible.current) {
      announce(next);
      return;
    }
    setPhase(next.name === 'failed' && next.reason === 'uncertain' ? CHOOSING : next);
  };
  return {
    phase,
    start: (request) => {
      if (running.current) {
        return;
      }
      running.current = true;
      setPhase({ name: 'launching' });
      const { draftId, choice, remember, repeat } = request;
      void client.launch({ draftId, choice, remember, repeat }).then(
        (result) => {
          const next = settledPhase(request, result);
          if (next.name === 'failed' && next.reason === 'uncertain') {
            onUnsettled(draftId, result.outcome);
          }
          settle(next);
        },
        (error: unknown) => {
          settle({ name: 'failed', text: errorText(error), reason: null });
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
