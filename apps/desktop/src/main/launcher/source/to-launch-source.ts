import type { LauncherSource } from '@relay/shared/domain';
import type { LaunchSource } from './launch-source';
import { mailLaunchSource } from './mail-launch-source';
import { ownLaunchSource } from './own-launch-source';
import { slackLaunchSource } from './slack-launch-source';

export const toLaunchSource = (source: LauncherSource): LaunchSource => {
  if (source.kind === 'own') {
    return ownLaunchSource(source);
  }
  return source.kind === 'slack' ? slackLaunchSource(source) : mailLaunchSource(source);
};
