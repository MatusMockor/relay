import type { HermesAgentConfig } from '@relay/shared';
import { ConnectInput } from '../task-systems/ConnectInput';
import { AgentForm } from './AgentForm';
import type { ConfigFormProps } from './config-form-props';
import { hermesValuesOf, parseHermesForm } from './hermes-form';
import { useSetupAction } from './use-agent-setup';
import { useFormValues } from './use-form-values';

export function HermesConfigForm({
  client,
  config,
  focusFirst,
  onSaved,
  onCancel,
}: ConfigFormProps<HermesAgentConfig>) {
  const action = useSetupAction();
  const { values, errors, bind, setErrors } = useFormValues(hermesValuesOf(config));
  const submit = async () => {
    const result = parseHermesForm(values);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors(null);
    if (await action.run(() => client.configure({ source: 'hermes', config: result.value }))) {
      onSaved();
    }
  };
  return (
    <AgentForm
      label="Nastaviť Hermes"
      submitLabel="Uložiť"
      pendingLabel="Ukladám…"
      action={action}
      errors={errors}
      focusFirst={focusFirst}
      onSubmit={() => {
        void submit();
      }}
      onCancel={onCancel}
    >
      <ConnectInput
        label="Adresa"
        type="url"
        placeholder="https://hermes.example.com"
        {...bind('baseUrl')}
      />
      <ConnectInput label="Poskytovateľ prihlásenia" maxLength={64} {...bind('signInProvider')} />
    </AgentForm>
  );
}
