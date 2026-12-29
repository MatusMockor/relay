import {
  ACTION_LABELS,
  FOLDER_NEEDED_TEXT,
  isFolderMissing,
  MACHINE_SUFFIXES,
  modelKeyOf,
  modelsOf,
  providersIn,
} from '@relay/agent-launch/choice';
import { agentLabel, isDefaultModel, modelOption } from '../default-model/default-model-labels';
import { DefaultModelNote } from '../default-model/DefaultModelNote';
import type { DefaultModel } from '../default-model/use-default-model';
import { emptyText, machinesEmptyText } from './empty-text';
import { FilterSelect } from './FilterSelect';
import { folderOptions, projectOption, WHOLE_PROJECT } from './picker-options';
import { PickerSelect } from './PickerSelect';
import { ProjectTools } from './ProjectTools';
import type { Picker } from './use-picker';

export interface PickerFieldsProps {
  readonly picker: Picker;
  readonly defaultModel: DefaultModel;
  readonly disabled: boolean;
}

export function PickerFields({ picker, defaultModel, disabled: isLocked }: PickerFieldsProps) {
  const disabled = isLocked || picker.busy;
  const { catalog, choice, machines } = picker;
  const projects = catalog?.projects ?? [];
  const agents = catalog?.agents ?? [];
  const actions = catalog?.actions ?? [];
  const project = choice?.project ?? null;
  const unconfirmed = choice?.isFolderUnconfirmed ?? false;
  const agent = choice?.agent ?? null;
  const models = agent === null ? [] : modelsOf(agents, agent);
  return (
    <div className="lch-flds">
      <FilterSelect
        label="Projekt"
        options={projects.map(projectOption)}
        value={project?.projectId ?? null}
        placeholder="Vyber projekt"
        emptyText={emptyText(picker, 'projects', 'Na tomto stroji nie je žiadny projekt')}
        disabled={disabled}
        onChange={(value) => {
          const picked = projects.find(({ projectId }) => projectId === value);
          if (picked !== undefined) {
            picker.chooseProject(picked);
          }
        }}
      />
      <ProjectTools picker={picker} disabled={disabled} />
      {project === null || (project.folders.length === 0 && !unconfirmed) ? null : (
        <FilterSelect
          label="Priečinok"
          options={folderOptions(project)}
          value={choice?.folder?.path ?? (unconfirmed ? null : WHOLE_PROJECT)}
          placeholder="Vyber priečinok"
          emptyText=""
          disabled={disabled}
          onChange={(value) => {
            picker.chooseFolder(project.folders.find(({ path }) => path === value) ?? null);
          }}
        />
      )}
      {choice !== null && isFolderMissing(choice) ? (
        <p className="lch-sub" role="status">
          {FOLDER_NEEDED_TEXT}
        </p>
      ) : null}
      <PickerSelect
        label="Kde"
        options={machines.map(({ environmentId, label, status }) => ({
          value: environmentId,
          label: `${label}${MACHINE_SUFFIXES[status]}`,
        }))}
        value={picker.environmentId}
        emptyText={machinesEmptyText(picker)}
        disabled={disabled}
        onChange={picker.chooseMachine}
      />
      <PickerSelect
        label="Agent"
        options={providersIn(agents).map((item) => ({
          value: item.instanceId,
          label: agentLabel(item),
        }))}
        value={agent?.instanceId ?? null}
        emptyText={emptyText(picker, 'agents', 'Na tomto stroji nie je dostupný žiadny agent')}
        disabled={disabled}
        onChange={(value) => {
          const picked = agents.find(({ instanceId }) => instanceId === value);
          if (picked !== undefined) {
            picker.chooseAgent(picked);
          }
        }}
      />
      <FilterSelect
        label="Model"
        options={models.map((item) =>
          modelOption(item, isDefaultModel(agents, defaultModel.value, item)),
        )}
        value={agent === null ? null : modelKeyOf(agent)}
        placeholder="Vyber model"
        emptyText={emptyText(picker, 'agents', 'Žiadny model nie je dostupný')}
        disabled={disabled}
        onChange={(value) => {
          const picked = models.find((item) => modelKeyOf(item) === value);
          if (picked !== undefined) {
            picker.chooseModel(picked);
          }
        }}
      />
      {agent === null ? null : (
        <DefaultModelNote
          defaultModel={defaultModel}
          isDefault={isDefaultModel(agents, defaultModel.value, agent)}
          disabled={disabled}
          onSave={() => {
            defaultModel.save(agent);
          }}
        />
      )}
      <PickerSelect
        label="Čo spraviť"
        options={actions.map((action) => ({ value: action, label: ACTION_LABELS[action] }))}
        value={choice?.action ?? null}
        emptyText={emptyText(picker, 'actions', 'Prihlásenie nepovoľuje žiadnu akciu')}
        disabled={disabled}
        onChange={(value) => {
          const picked = actions.find((action) => action === value);
          if (picked !== undefined) {
            picker.chooseAction(picked);
          }
        }}
      />
    </div>
  );
}
