import { createHash } from 'node:crypto';
import type {
  AgentAction,
  LaunchAgent,
  LaunchFolder,
  LaunchMachine,
  LaunchProject,
} from '@relay/agent-launch';

const VALUE_LENGTH = 22;

export const WHOLE_PROJECT = 'whole-project';

const digest = (...identity: string[]): string =>
  createHash('sha256').update(JSON.stringify(identity)).digest('base64url').slice(0, VALUE_LENGTH);

export const optionValueOf = {
  machine: ({ environmentId }: Pick<LaunchMachine, 'environmentId'>): string =>
    digest('machine', environmentId),
  project: ({ projectId }: Pick<LaunchProject, 'projectId'>): string =>
    digest('project', projectId),
  folder: ({ path }: Pick<LaunchFolder, 'path'>): string => digest('folder', path),
  agent: ({ instanceId }: Pick<LaunchAgent, 'instanceId'>): string => digest('agent', instanceId),
  model: ({ instanceId, model }: Pick<LaunchAgent, 'instanceId' | 'model'>): string =>
    digest('model', instanceId, model),
  child: (name: string): string => digest('child', name),
  action: (action: AgentAction): string => action,
};
