import { type AiModelOption, AiModelOptionSchema } from '@relay/shared/domain';
import type { z } from 'zod';

export interface ModelCandidate {
  readonly id: string;
  readonly label: string;
  readonly resolvedId: string | null;
  readonly efforts: readonly string[];
  readonly defaultEffort: string | null;
  readonly isDefault: boolean;
}

export const parseEntries = <Schema extends z.ZodType>(
  entries: readonly unknown[],
  schema: Schema,
): z.output<Schema>[] =>
  entries.flatMap((entry) => {
    const parsed = schema.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  });

export const toModelOptions = (candidates: readonly ModelCandidate[]): AiModelOption[] => {
  const options = parseEntries(candidates, AiModelOptionSchema);
  return options.filter(
    (option, index) => options.findIndex((other) => other.id === option.id) === index,
  );
};
