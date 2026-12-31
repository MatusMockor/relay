import { matchModel, modelKeyOf, modelsOf, providersIn } from '@relay/agent-launch/choice';
import type { LauncherConnection } from '@relay/shared';
import { Button } from '@relay/ui';
import { useQuery } from '@tanstack/react-query';
import { SettingRow } from '../../settings/SettingRow';
import { agentLabel, DEFAULT_NOT_SAVED, modelOption } from '../default-model/default-model-labels';
import { useDefaultModel } from '../default-model/use-default-model';
import type { LauncherAccountClient } from '../launcher-client';
import { errorText, loadFailureText } from '../launcher-labels';
import { FilterSelect } from '../picker/FilterSelect';
import { PickerSelect } from '../picker/PickerSelect';

const UNSET = 'Nenastavený';

const unlisted = (name: string | undefined): string =>
  name === undefined ? UNSET : `${name} (nie je v zozname)`;

export interface DefaultModelSettingsProps {
  readonly client: LauncherAccountClient;
  readonly connection: LauncherConnection;
  readonly scope?: string;
  readonly onSignIn: () => void;
}

export function DefaultModelSettings({
  client,
  connection,
  scope = 'launcher',
  onSignIn,
}: DefaultModelSettingsProps) {
  const defaultModel = useDefaultModel(client, scope);
  const models = useQuery({
    queryKey: [scope, 'models', connection.serverUrl, connection.expiresAt],
    queryFn: () => client.models(),
    staleTime: 0,
    retry: false,
    networkMode: 'always',
  });
  const agents = models.data?.agents ?? [];
  const { value } = defaultModel;
  const chosen = value === null ? null : matchModel(agents, value);
  const provider =
    chosen ?? agents.find(({ instanceId }) => instanceId === value?.instanceId) ?? null;
  const failure = models.data?.failure ?? null;
  const failed = models.error === null ? null : errorText(models.error);
  const problem = failure === null ? failed : loadFailureText(failure);
  const emptyText = models.isFetching ? 'Načítavam…' : unlisted(value?.model);
  const disabled = !defaultModel.loaded || defaultModel.saving;
  return (
    <>
      <SettingRow
        stacked
        title="Predvolený model"
        description="Použije sa, keď odosielateľ alebo kanál nemá zapamätanú vlastnú voľbu."
      >
        <div className="lch-flds">
          <PickerSelect
            label="Agent"
            options={providersIn(agents).map((agent) => ({
              value: agent.instanceId,
              label: agentLabel(agent),
            }))}
            value={provider?.instanceId ?? null}
            placeholder={unlisted(value?.instanceId)}
            emptyText={emptyText}
            disabled={disabled}
            onChange={(instanceId) => {
              const [first] = modelsOf(agents, { instanceId });
              if (first !== undefined) {
                defaultModel.save(first);
              }
            }}
          />
          <FilterSelect
            label="Model"
            options={(provider === null ? [] : modelsOf(agents, provider)).map((agent) =>
              modelOption(agent, false),
            )}
            value={chosen === null ? null : modelKeyOf(chosen)}
            placeholder={unlisted(value?.model)}
            emptyText={emptyText}
            disabled={disabled}
            onChange={(key) => {
              const picked = agents.find((agent) => modelKeyOf(agent) === key);
              if (picked !== undefined) {
                defaultModel.save(picked);
              }
            }}
          />
        </div>
      </SettingRow>
      {defaultModel.unsaved ? (
        <p className="ts-err" role="alert">
          {DEFAULT_NOT_SAVED}
        </p>
      ) : null}
      {problem === null || models.isFetching ? null : (
        <div className="lch-problem" role="alert">
          <p>{problem}</p>
          {failure?.reason === 'sign-in-required' ? (
            <Button onClick={onSignIn}>Prihlásiť sa</Button>
          ) : null}
          <Button
            onClick={() => {
              void models.refetch();
            }}
          >
            Skúsiť znova
          </Button>
        </div>
      )}
    </>
  );
}
