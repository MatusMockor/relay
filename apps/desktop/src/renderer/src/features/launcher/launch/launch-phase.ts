import type {
  LauncherEarlier,
  LauncherFailure,
  LauncherLaunchResult,
  LaunchProjectOption,
} from '@relay/shared';
import { ALREADY_STARTED_TEXT, launchFailureText, startedText } from '../launcher-labels';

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

export interface SettledLaunch {
  readonly phase: LaunchPhase;
  readonly earlier: Partial<LauncherEarlier> | null;
  readonly news: { readonly text: string; readonly failed: boolean };
}

export const CHOOSING: LaunchPhase = { name: 'choosing' };

export const failedLaunch = (
  text: string,
  reason: LauncherFailure['reason'] | null,
): SettledLaunch => ({
  phase: { name: 'failed', text, reason },
  earlier: null,
  news: { text, failed: true },
});

export const settledLaunch = (
  project: LaunchProjectOption,
  { outcome, choiceSaved }: LauncherLaunchResult,
): SettledLaunch => {
  if (outcome.status === 'failed') {
    const { reason, detail } = outcome;
    const failed = failedLaunch(launchFailureText(outcome), reason);
    return reason === 'uncertain'
      ? { ...failed, phase: CHOOSING, earlier: { unsettled: { reason, detail } } }
      : failed;
  }
  const { url } = outcome;
  if (outcome.isEarlier === true) {
    return {
      phase: CHOOSING,
      earlier: { started: { url, choiceSaved }, unsettled: null },
      news: { text: ALREADY_STARTED_TEXT, failed: false },
    };
  }
  const text = startedText(project);
  return {
    phase: { name: 'started', text, url, choiceSaved },
    earlier: null,
    news: { text, failed: false },
  };
};
