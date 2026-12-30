import type { DiscordLaunchServiceState } from '@relay/shared';
import type { StatusTone } from '@relay/ui';
import { skipToken, useQuery } from '@tanstack/react-query';
import { useDiscordLaunchVisible } from '../../data/hooks/use-source-visibility';
import { SERVICE_STATES } from '../discord-launch/service-labels';
import { DISCORD_LAUNCH_SCOPE, useDiscordLaunchClient } from '../discord-launch/use-discord-launch';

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
  const { data } = useQuery({
    queryKey: [DISCORD_LAUNCH_SCOPE, 'state'],
    queryFn: client === null || !visible ? skipToken : () => client.state(),
    staleTime: 0,
    networkMode: 'always',
  });
  const state = visible ? (data?.service.state ?? 'off') : 'off';
  return { tone: TONES[state], label: SERVICE_STATES[state] };
};
