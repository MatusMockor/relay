import type { LaunchChoice } from '@relay/agent-launch';
import { LOCAL } from './memory-agent-directory';

export const launchChoice = (overrides: Partial<LaunchChoice> = {}): LaunchChoice => ({
  environmentId: LOCAL,
  projectId: 'alpha',
  folderPath: null,
  instanceId: 'codex',
  model: 'gpt',
  action: 'propose',
  ...overrides,
});
