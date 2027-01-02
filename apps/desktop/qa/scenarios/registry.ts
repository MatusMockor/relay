import { z } from 'zod';

export const SCENARIOS = [
  'smoke',
  'actions',
  'large-account',
  'gmail-copies',
  'gmail-large',
  'gmail-upgrade',
  'profile-upgrade',
  'unsent-mail',
  'ask-selection',
  'sources',
  'discord-launch',
  'hub',
  'agent-work',
  'agent-farm',
] as const;

export const ScenarioNameSchema = z.enum(SCENARIOS);

export type ScenarioName = z.infer<typeof ScenarioNameSchema>;
