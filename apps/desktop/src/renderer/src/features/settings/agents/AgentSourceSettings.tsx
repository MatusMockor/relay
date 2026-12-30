import type { AgentSourceKind } from '@relay/shared';
import { Button, ConfirmDialog } from '@relay/ui';
import { type ComponentType, type ReactNode, useState } from 'react';
import type { AgentOverviewClient } from '../../agents/agent-overview-client';
import { SOURCE_NAME } from '../../agents/source-meta';
import { SettingRow } from '../SettingRow';
import { SettingsGroup } from '../SettingsGroup';
import type { ConfigFormProps } from './config-form-props';
import { useSetupAction } from './use-agent-setup';

export interface AgentSourceSettingsProps<Config> {
  readonly client: AgentOverviewClient;
  readonly source: AgentSourceKind;
  readonly config: Config | null;
  readonly address: (config: Config) => string;
  readonly Form: ComponentType<ConfigFormProps<Config>>;
  readonly guide: ReactNode;
  readonly focusFirst: boolean;
  readonly children?: ReactNode;
}

export function AgentSourceSettings<Config>({
  client,
  source,
  config,
  address,
  Form,
  guide,
  focusFirst,
  children,
}: AgentSourceSettingsProps<Config>) {
  const [mode, setMode] = useState<'view' | 'edit' | 'remove'>('view');
  const removal = useSetupAction();
  const name = SOURCE_NAME[source];
  const close = () => {
    setMode('view');
  };
  if (config === null || mode === 'edit') {
    return (
      <>
        <SettingsGroup title="Pripojenie" />
        <Form
          client={client}
          config={config}
          focusFirst={focusFirst || mode === 'edit'}
          onSaved={close}
          {...(config === null ? {} : { onCancel: close })}
        />
        <div className="cn-guide">{guide}</div>
      </>
    );
  }
  return (
    <>
      <SettingsGroup title="Pripojenie" />
      <SettingRow title="Adresa" description={removal.failure ?? address(config)}>
        <Button
          aria-label={`Upraviť ${name}`}
          onClick={() => {
            setMode('edit');
          }}
        >
          Upraviť
        </Button>
        <Button
          variant="danger"
          aria-label={`Odstrániť ${name}`}
          disabled={removal.pending}
          onClick={() => {
            setMode('remove');
          }}
        >
          Odstrániť
        </Button>
      </SettingRow>
      {children}
      {mode === 'remove' ? (
        <ConfirmDialog
          title={`Odstrániť ${name}?`}
          text="Zmaže sa adresa aj prihlásenie uložené v tomto zariadení. V samotnej službe sa nič nezmení."
          confirmLabel="Odstrániť"
          onCancel={close}
          onConfirm={() => {
            close();
            void removal.run(() => client.configure({ source, config: null }));
          }}
        />
      ) : null}
    </>
  );
}
