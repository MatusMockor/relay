import type { AgentAction, LaunchFolder } from '../contract';
import type {
  T3GrantedMode,
  T3InteractionMode,
  T3Provider,
  T3RuntimeMode,
  T3WorkspaceStrategy,
} from '../ports';
import { allowsMode } from './granted-mode';

export interface ActionPlan {
  runtimeMode: T3RuntimeMode;
  interactionMode: T3InteractionMode;
  workspaceStrategy: T3WorkspaceStrategy;
}

export const ACTION_PLANS: Readonly<Record<AgentAction, ActionPlan>> = {
  check: {
    runtimeMode: 'approval-required',
    interactionMode: 'default',
    workspaceStrategy: { type: 'root' },
  },
  propose: {
    runtimeMode: 'approval-required',
    interactionMode: 'default',
    workspaceStrategy: { type: 'root' },
  },
  fix: {
    runtimeMode: 'auto-accept-edits',
    interactionMode: 'default',
    workspaceStrategy: { type: 'worktree' },
  },
};

export const workspaceFor = (
  { workspaceStrategy }: ActionPlan,
  folder: LaunchFolder | null,
): T3WorkspaceStrategy => {
  if (folder === null || workspaceStrategy.type === 'root') {
    return workspaceStrategy;
  }
  return { ...workspaceStrategy, repositories: [{ path: folder.path }] };
};

const ACTIONS = ['check', 'propose', 'fix'] as const satisfies readonly AgentAction[];

export const actionsWithin = (granted: T3GrantedMode): AgentAction[] =>
  ACTIONS.filter((action) => allowsMode(granted, ACTION_PLANS[action].runtimeMode));

export const providerOffers = (provider: T3Provider, model: string): boolean =>
  (provider.omittedModels ?? 0) > 0 || provider.models.some(({ id }) => id === model);

export const providerSupports = (provider: T3Provider, mode: T3RuntimeMode): boolean =>
  provider.canRunChildTask && (provider.runtimeModes?.includes(mode) ?? true);
