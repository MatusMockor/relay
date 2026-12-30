import type { SourceKey } from '@relay/shared';
import type { StatusTone } from '@relay/ui';
import { useSourceVisibility } from '../../data/hooks/use-source-visibility';
import type { SettingsSection } from '../../state/ui-store';
import { useSourceStates } from '../connect/use-source-states';
import { useDiscordLaunchStatus } from './use-discord-launch-status';

export interface SectionState {
  readonly tone: StatusTone;
  readonly label: string;
}

const HIDDEN: SectionState = { tone: 'off', label: 'Skryté' };

export const useSectionStates = (): Partial<Record<SettingsSection, SectionState>> => {
  const states = useSourceStates();
  const { hiddenSources } = useSourceVisibility();
  const discordLaunch = useDiscordLaunchStatus();
  const of = (source: SourceKey): SectionState =>
    hiddenSources.includes(source) ? HIDDEN : states[source];
  return {
    messenger: of('slack'),
    discord: of('discord'),
    discordLaunch,
    t3: of('t3'),
    hermes: of('hermes'),
    paperclip: of('paperclip'),
  };
};
