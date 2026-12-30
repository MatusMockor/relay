import type { T3AgentConfig } from '@relay/shared';
import { ConnectInput } from '../task-systems/ConnectInput';
import { AgentForm } from './AgentForm';
import type { ConfigFormProps } from './config-form-props';
import { parseT3Form, t3ValuesOf } from './t3-form';
import { useSetupAction } from './use-agent-setup';
import { useFormValues } from './use-form-values';

export function T3ConfigForm({
  client,
  config,
  focusFirst,
  onSaved,
  onCancel,
}: ConfigFormProps<T3AgentConfig>) {
  const action = useSetupAction();
  const { values, errors, bind, setErrors } = useFormValues(t3ValuesOf(config));
  const submit = async () => {
    const result = parseT3Form(values);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors(null);
    if (await action.run(() => client.configure({ source: 't3', config: result.value }))) {
      onSaved();
    }
  };
  return (
    <AgentForm
      label="Nastaviť T3 Code"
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
        label="Adresa MCP servera"
        type="url"
        placeholder="https://t3.example.com/mcp"
        {...bind('mcpUrl')}
      />
      <ConnectInput
        label="Adresa webu, kde sa otvárajú vlákna"
        type="url"
        placeholder="https://app.t3.codes"
        {...bind('webUrl')}
      />
      <ConnectInput label="Názov stroja (nepovinné)" maxLength={100} {...bind('machineName')} />
    </AgentForm>
  );
}
