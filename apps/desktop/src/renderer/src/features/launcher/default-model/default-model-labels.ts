import { DEFAULT_MODEL_SUFFIX, matchModel, modelKeyOf } from '@relay/agent-launch/choice';
import type { LaunchAgentOption, LauncherModelReference } from '@relay/shared';
import type { FilterOption } from '../picker/filter-options';

export const DEFAULT_NOT_SAVED = 'Predvolený model sa nepodarilo uložiť.';

export const isDefaultModel = (
  agents: readonly LaunchAgentOption[],
  defaultModel: LauncherModelReference | null,
  agent: LaunchAgentOption,
): boolean => {
  const preset = defaultModel === null ? null : matchModel(agents, defaultModel);
  return preset !== null && modelKeyOf(preset) === modelKeyOf(agent);
};

export const modelOption = (agent: LaunchAgentOption, isDefault: boolean): FilterOption => ({
  value: modelKeyOf(agent),
  label: isDefault ? `${agent.modelName}${DEFAULT_MODEL_SUFFIX}` : agent.modelName,
  description: null,
});

export const agentLabel = ({ provider, vendor }: LaunchAgentOption): string =>
  vendor === null ? provider : `${provider} - ${vendor}`;
