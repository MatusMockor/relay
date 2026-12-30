import { useDeviceSettings } from '../../data/hooks/use-device-settings';
import { useLauncherVisible } from '../../data/hooks/use-source-visibility';
import { useStoredDiscordChecks } from '../discord-checks/use-discord-checks';
import {
  useDiscordLaunchClient,
  useDiscordLaunchStateQuery,
} from '../discord-launch/use-discord-launch';
import { isFilled, reportOf, type SourceReport } from './source-report';

const useApplicationReport = (): SourceReport => {
  const client = useDiscordLaunchClient();
  const launcher = useLauncherVisible();
  const asked = launcher ? client : null;
  const state = useDiscordLaunchStateQuery(asked, Infinity);
  return asked === null ? 'missing' : reportOf(state, ({ application }) => application !== null);
};

const useChecksReport = (): SourceReport => {
  const { asked, answer } = useStoredDiscordChecks();
  return asked ? reportOf(answer, isFilled) : 'missing';
};

export const useDiscordReport = (): SourceReport => {
  const settings = reportOf(useDeviceSettings(), ({ discord }) => isFilled(discord.shortcuts));
  const setup = [useApplicationReport(), useChecksReport()];
  if (settings !== 'missing') {
    return settings;
  }
  if (setup.includes('connected')) {
    return 'connected';
  }
  return setup.includes('loading') ? 'loading' : 'missing';
};
