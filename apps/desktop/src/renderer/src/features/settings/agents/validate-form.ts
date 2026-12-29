import type { z } from 'zod';

export type FormErrors<Field extends string> = Readonly<Partial<Record<Field, string>>>;

export type FormResult<Value, Field extends string> =
  | { readonly ok: true; readonly value: Value }
  | { readonly ok: false; readonly errors: FormErrors<Field> };

export interface FormFieldRule<Field extends string> {
  readonly path: string;
  readonly field: Field;
  readonly message: string;
}

export const validateForm = <Value, Field extends string>(
  schema: z.ZodType<Value>,
  input: unknown,
  rules: readonly FormFieldRule<Field>[],
): FormResult<Value, Field> => {
  const parsed = schema.safeParse(input);
  if (parsed.success) {
    return { ok: true, value: parsed.data };
  }
  const errors: Partial<Record<Field, string>> = {};
  for (const issue of parsed.error.issues) {
    const rule = rules.find(({ path }) => path === issue.path.join('.'));
    if (rule !== undefined && errors[rule.field] === undefined) {
      errors[rule.field] = issue.code === 'custom' ? issue.message : rule.message;
    }
  }
  return { ok: false, errors };
};

export const optionalText = (value: string): string | null => {
  const text = value.trim();
  return text === '' ? null : text;
};

export const portOf = (value: string): number => {
  const text = value.trim();
  return /^\d+$/.test(text) ? Number(text) : Number.NaN;
};
