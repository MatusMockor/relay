import { type T3AgentConfig, T3AgentConfigSchema } from '@relay/shared';
import { type FormFieldRule, type FormResult, optionalText, validateForm } from './validate-form';

export type T3Field = 'mcpUrl' | 'webUrl' | 'machineName';

const RULES: readonly FormFieldRule<T3Field>[] = [
  { path: 'mcpUrl', field: 'mcpUrl', message: 'Zadaj celú adresu MCP servera.' },
  { path: 'webUrl', field: 'webUrl', message: 'Zadaj celú adresu webu T3 Code.' },
  { path: 'machineName', field: 'machineName', message: 'Názov môže mať najviac 100 znakov.' },
];

export const t3ValuesOf = (config: T3AgentConfig | null): Record<T3Field, string> => ({
  mcpUrl: config?.mcpUrl ?? '',
  webUrl: config?.webUrl ?? '',
  machineName: config?.machineName ?? '',
});

export const parseT3Form = (
  values: Readonly<Record<T3Field, string>>,
): FormResult<T3AgentConfig, T3Field> =>
  validateForm(
    T3AgentConfigSchema,
    {
      mcpUrl: values.mcpUrl.trim(),
      webUrl: values.webUrl.trim(),
      machineName: optionalText(values.machineName),
    },
    RULES,
  );
