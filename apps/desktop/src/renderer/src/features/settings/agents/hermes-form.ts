import { type HermesAgentConfig, HermesAgentConfigSchema } from '@relay/shared';
import { type FormFieldRule, type FormResult, validateForm } from './validate-form';

export type HermesField = 'baseUrl' | 'signInProvider';

const RULES: readonly FormFieldRule<HermesField>[] = [
  { path: 'baseUrl', field: 'baseUrl', message: 'Zadaj celú adresu Hermesa.' },
  {
    path: 'signInProvider',
    field: 'signInProvider',
    message: 'Zadaj názov poskytovateľa bez medzier a diakritiky.',
  },
];

export const hermesValuesOf = (config: HermesAgentConfig | null): Record<HermesField, string> => ({
  baseUrl: config?.baseUrl ?? '',
  signInProvider: config?.signInProvider ?? '',
});

export const parseHermesForm = (
  values: Readonly<Record<HermesField, string>>,
): FormResult<HermesAgentConfig, HermesField> =>
  validateForm(
    HermesAgentConfigSchema,
    { baseUrl: values.baseUrl.trim(), signInProvider: values.signInProvider.trim() },
    RULES,
  );
