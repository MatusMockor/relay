import { z } from 'zod';

export const AiEffortSchema = z.enum(['low', 'medium', 'high', 'xhigh', 'max']);
export type AiEffort = z.infer<typeof AiEffortSchema>;

export const AI_EFFORT_LABELS: Readonly<Record<AiEffort, string>> = {
  low: 'Nízky',
  medium: 'Stredný',
  high: 'Vysoký',
  xhigh: 'Veľmi vysoký',
  max: 'Max',
};

export const DEFAULT_AI_EFFORT: AiEffort = 'medium';

export const AiModelIdSchema = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[^\s-]\S*$/);

const knownEffort = (value: string): AiEffort[] => {
  const effort = AiEffortSchema.safeParse(value);
  return effort.success ? [effort.data] : [];
};

export const AiEffortListSchema = z
  .array(z.string())
  .transform((values) => [...new Set(values.flatMap(knownEffort))]);

export const AiModelOptionSchema = z.object({
  id: AiModelIdSchema,
  label: z.string().trim().min(1).max(200),
  resolvedId: AiModelIdSchema.nullable(),
  efforts: AiEffortListSchema,
  defaultEffort: AiEffortSchema.nullable().catch(null),
  isDefault: z.boolean(),
});
export type AiModelOption = z.infer<typeof AiModelOptionSchema>;
