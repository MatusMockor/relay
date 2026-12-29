import {
  type AiEffort,
  type AiModelCatalogEntries,
  type AiModelOption,
  type AiRunnerKind,
  DEFAULT_AI_EFFORT,
  defaultAiModel,
  findAiModel,
  modelsOf,
} from '@relay/shared';

export interface ModelChoice {
  readonly runner: AiRunnerKind;
  readonly model: string | null;
  readonly effort: AiEffort | null;
}

export const RUNNERS: readonly AiRunnerKind[] = ['claude', 'codex'];

export const chosenOption = (
  catalog: AiModelCatalogEntries,
  { runner, model }: ModelChoice,
): AiModelOption | null =>
  model === null ? defaultAiModel(catalog, runner) : findAiModel(catalog, runner, model);

export const isUnavailable = (catalog: AiModelCatalogEntries, choice: ModelChoice): boolean =>
  choice.model !== null &&
  modelsOf(catalog, choice.runner).length > 0 &&
  chosenOption(catalog, choice) === null;

export const choiceEfforts = (
  catalog: AiModelCatalogEntries,
  choice: ModelChoice,
): readonly AiEffort[] => chosenOption(catalog, choice)?.efforts ?? [];

export const defaultEffortOf = (option: AiModelOption | null): AiEffort | null => {
  const effort = option?.defaultEffort ?? DEFAULT_AI_EFFORT;
  return option?.efforts.includes(effort) === true ? effort : null;
};

export const effectiveEffort = (
  catalog: AiModelCatalogEntries,
  choice: ModelChoice,
): AiEffort | null => {
  const option = chosenOption(catalog, choice);
  if (option === null) {
    return choice.effort;
  }
  if (choice.effort !== null && option.efforts.includes(choice.effort)) {
    return choice.effort;
  }
  return defaultEffortOf(option);
};

const withSupportedEffort = (catalog: AiModelCatalogEntries, choice: ModelChoice): ModelChoice => {
  const option = chosenOption(catalog, choice);
  if (option === null || choice.effort === null || option.efforts.includes(choice.effort)) {
    return choice;
  }
  return { ...choice, effort: null };
};

export const withSelection = (
  catalog: AiModelCatalogEntries,
  choice: ModelChoice,
  runner: AiRunnerKind,
  model: string | null,
): ModelChoice => withSupportedEffort(catalog, { runner, model, effort: choice.effort });

export const withRunner = (
  catalog: AiModelCatalogEntries,
  choice: ModelChoice,
  runner: AiRunnerKind,
): ModelChoice =>
  runner === choice.runner ? choice : withSelection(catalog, choice, runner, null);

export const explicitModel = (
  catalog: AiModelCatalogEntries,
  runner: AiRunnerKind,
): string | null => (defaultAiModel(catalog, runner) ?? modelsOf(catalog, runner)[0])?.id ?? null;

export const withEffort = (choice: ModelChoice, effort: AiEffort): ModelChoice => ({
  ...choice,
  effort,
});

export const inheritsSettings = (choice: ModelChoice): boolean =>
  choice.model === null && choice.effort === null;

export const withSettings = (choice: ModelChoice): ModelChoice => ({
  ...choice,
  model: null,
  effort: null,
});
