import type { DiscordLaunchState } from '@relay/shared';
import { setUi } from '../../state/ui-store';
import type { DiscordLaunchClient } from '../discord-launch/discord-launch-client';

export interface ReadyLaunch {
  readonly kind: 'ready';
  readonly client: Pick<DiscordLaunchClient, 'setEnabled' | 'restart'>;
  readonly state: DiscordLaunchState;
}

export type LaunchSetup =
  | { readonly kind: 'browser' }
  | { readonly kind: 'hidden' }
  | { readonly kind: 'loading' }
  | { readonly kind: 'failed'; readonly error: Error }
  | ReadyLaunch;

export const isLaunchMissing = (launch: LaunchSetup): boolean =>
  launch.kind === 'browser' || (launch.kind === 'ready' && launch.state.application === null);

export const openLaunchSettings = (): void => {
  setUi({ overlay: { kind: 'settings', section: 'discordLaunch', adding: false } });
};
