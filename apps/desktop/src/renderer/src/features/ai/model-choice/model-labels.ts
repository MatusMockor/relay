import type { AiModelCatalogEntries, AiRunnerKind } from '@relay/shared';
import { chosenOption, type ModelChoice } from './model-choice';

export const RUNNER_LABELS: Readonly<Record<AiRunnerKind, string>> = {
  claude: 'Claude Code',
  codex: 'Codex',
};

export const AUTOMATIC_CHOICE_LABEL = 'Automaticky';
export const SETTINGS_CHOICE_LABEL = 'Podľa nastavení';
export const UNLISTED_LABEL = 'nie je v zozname';
export const NO_MODELS_LABEL = 'Zoznam modelov nie je k dispozícii.';

export const modelLabel = (catalog: AiModelCatalogEntries, choice: ModelChoice): string => {
  if (choice.model === null) {
    return AUTOMATIC_CHOICE_LABEL;
  }
  return chosenOption(catalog, choice)?.label ?? choice.model;
};
