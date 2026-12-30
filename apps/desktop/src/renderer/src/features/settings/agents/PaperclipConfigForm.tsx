import type { PaperclipAgentConfig } from '@relay/shared';
import { Segmented, type SegmentedOption } from '@relay/ui';
import { useState } from 'react';
import { ConnectInput } from '../task-systems/ConnectInput';
import { AgentForm } from './AgentForm';
import type { ConfigFormProps } from './config-form-props';
import { type PaperclipKind, paperclipValuesOf, parsePaperclipForm } from './paperclip-form';
import { PaperclipConnectionFields } from './PaperclipConnectionFields';
import { useSetupAction } from './use-agent-setup';
import { useFormValues } from './use-form-values';

const CONNECTIONS: readonly SegmentedOption<PaperclipKind>[] = [
  { value: 'direct', label: 'Priamo' },
  { value: 'ssh', label: 'Cez SSH' },
];

export function PaperclipConfigForm({
  client,
  config,
  focusFirst,
  onSaved,
  onCancel,
}: ConfigFormProps<PaperclipAgentConfig>) {
  const action = useSetupAction();
  const [kind, setKind] = useState<PaperclipKind>(config?.connection.kind ?? 'direct');
  const { values, errors, bind, setErrors } = useFormValues(paperclipValuesOf(config));
  const submit = async () => {
    const result = parsePaperclipForm(kind, values);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors(null);
    if (await action.run(() => client.configure({ source: 'paperclip', config: result.value }))) {
      onSaved();
    }
  };
  return (
    <AgentForm
      label="Nastaviť Paperclip"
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
      <Segmented
        label="Pripojenie"
        options={CONNECTIONS}
        value={kind}
        onChange={(next) => {
          setKind(next);
          setErrors(null);
        }}
      />
      <PaperclipConnectionFields kind={kind} bind={bind} />
      <ConnectInput
        label="Adresa webu na otváranie odkazov (nepovinné)"
        type="url"
        placeholder="https://paperclip.example.com"
        {...bind('webUrl')}
      />
    </AgentForm>
  );
}
