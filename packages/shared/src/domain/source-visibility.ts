import { z } from 'zod';
import { type AgentSourceKind, AgentSourceKindSchema } from './agent-overview';

export const SourceKeySchema = z.enum(['slack', 'discord', 't3', 'hermes', 'paperclip', 'mail']);
export type SourceKey = z.infer<typeof SourceKeySchema>;

export const SOURCE_KEYS: readonly SourceKey[] = SourceKeySchema.options;
export const AGENT_SOURCE_KEYS: readonly AgentSourceKind[] = AgentSourceKindSchema.options;

export const HiddenSourcesSchema = z
  .array(SourceKeySchema)
  .transform((keys) => SOURCE_KEYS.filter((key) => keys.includes(key)));

export interface SourceVisibility {
  readonly hiddenSources: readonly SourceKey[];
}

export const isSourceVisible = ({ hiddenSources }: SourceVisibility, key: SourceKey): boolean =>
  !hiddenSources.includes(key);

export const visibleSources = (settings: SourceVisibility): SourceKey[] =>
  SOURCE_KEYS.filter((key) => isSourceVisible(settings, key));

export const visibleAgentSources = (settings: SourceVisibility): AgentSourceKind[] =>
  AGENT_SOURCE_KEYS.filter((key) => isSourceVisible(settings, key));

export const isAgentOverviewEnabled = (settings: SourceVisibility): boolean =>
  visibleAgentSources(settings).length > 0;

export const isLauncherEnabled = (settings: SourceVisibility): boolean =>
  isSourceVisible(settings, 't3');

export const isDiscordLaunchEnabled = (settings: SourceVisibility): boolean =>
  isLauncherEnabled(settings) && isSourceVisible(settings, 'discord');

export const withSourceHidden = (
  { hiddenSources }: SourceVisibility,
  key: SourceKey,
  hidden: boolean,
): SourceKey[] =>
  SOURCE_KEYS.filter((item) => (item === key ? hidden : hiddenSources.includes(item)));
