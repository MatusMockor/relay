import { useDeviceSettings } from '../../data/hooks/use-device-settings';
import { useDiscordLaunchVisible } from '../../data/hooks/use-source-visibility';
import { useStoredDiscordChecks } from '../discord-checks/use-discord-checks';
import {
  useDiscordLaunchClient,
  useDiscordLaunchStateQuery,
} from '../discord-launch/use-discord-launch';
import { isFilled, reportOf, type SourceReport } from './source-report';
import { useStoredSources } from './use-stored-sources';

const useApplicationReport = (): SourceReport => {
  const client = useDiscordLaunchClient();
  const visible = useDiscordLaunchVisible();
  const state = useDiscordLaunchStateQuery(visible ? client : null, Infinity);
  const stored = useStoredSources();
  if (client === null) {
    return 'missing';
  }
  return visible
    ? reportOf(state, ({ application }) => application !== null)
    : reportOf(stored, (sources) => sources.includes('discord'));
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
