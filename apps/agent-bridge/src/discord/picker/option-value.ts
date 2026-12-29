import { createHash } from 'node:crypto';
import type { AgentAction, LaunchAgent, LaunchMachine, LaunchProject } from '@relay/agent-launch';

const VALUE_LENGTH = 22;

const digest = (...identity: string[]): string =>
  createHash('sha256').update(JSON.stringify(identity)).digest('base64url').slice(0, VALUE_LENGTH);

export const optionValueOf = {
  machine: ({ environmentId }: Pick<LaunchMachine, 'environmentId'>): string =>
    digest('machine', environmentId),
  project: ({ projectId }: Pick<LaunchProject, 'projectId'>): string =>
    digest('project', projectId),
  agent: ({ instanceId, model }: Pick<LaunchAgent, 'instanceId' | 'model'>): string =>
    digest('agent', instanceId, model),
  action: (action: AgentAction): string => action,
};
