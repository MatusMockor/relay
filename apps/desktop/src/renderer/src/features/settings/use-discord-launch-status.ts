import type { DiscordLaunchServiceState } from '@relay/shared';
import type { StatusTone } from '@relay/ui';
import { useDiscordLaunchVisible } from '../../data/hooks/use-source-visibility';
import { SERVICE_STATES } from '../discord-launch/service-labels';
import {
  useDiscordLaunchClient,
  useDiscordLaunchStateQuery,
} from '../discord-launch/use-discord-launch';

const TONES: Readonly<Record<DiscordLaunchServiceState, StatusTone>> = {
  off: 'off',
  stopping: 'busy',
  connecting: 'busy',
  running: 'ok',
  'waiting-limit': 'warn',
  'sign-in-required': 'warn',
  error: 'bad',
};

export const useDiscordLaunchStatus = (): { readonly tone: StatusTone; readonly label: string } => {
  const client = useDiscordLaunchClient();
  const visible = useDiscordLaunchVisible();
  const { data } = useDiscordLaunchStateQuery(visible ? client : null);
  const state = visible ? (data?.service.state ?? 'off') : 'off';
  return { tone: TONES[state], label: SERVICE_STATES[state] };
};
