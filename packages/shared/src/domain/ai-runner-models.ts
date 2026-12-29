import { z } from 'zod';
import { type AiRunnerKind, AiRunnerKindSchema } from './ai';
import { type AiModelOption, AiModelOptionSchema } from './ai-model-catalog';
import { IsoDateTimeSchema } from './primitives';

export const AiRunnerModelsSchema = z.object({
  runner: AiRunnerKindSchema,
  models: z.array(AiModelOptionSchema),
  refreshedAt: IsoDateTimeSchema.nullable(),
});
export type AiRunnerModels = z.infer<typeof AiRunnerModelsSchema>;

export const AiModelCatalogSchema = z.array(AiRunnerModelsSchema);
export type AiModelCatalogEntries = readonly AiRunnerModels[];

export const modelsOf = (
  catalog: AiModelCatalogEntries,
  runner: AiRunnerKind,
): readonly AiModelOption[] => catalog.find((entry) => entry.runner === runner)?.models ?? [];

export const findModelOption = (
  models: readonly AiModelOption[],
  modelId: string,
): AiModelOption | null =>
  models.find((model) => model.id === modelId) ??
  models.find((model) => model.resolvedId === modelId) ??
  null;

export const findAiModel = (
  catalog: AiModelCatalogEntries,
  runner: AiRunnerKind,
  modelId: string,
): AiModelOption | null => findModelOption(modelsOf(catalog, runner), modelId);

export const defaultAiModel = (
  catalog: AiModelCatalogEntries,
  runner: AiRunnerKind,
): AiModelOption | null => modelsOf(catalog, runner).find((model) => model.isDefault) ?? null;
