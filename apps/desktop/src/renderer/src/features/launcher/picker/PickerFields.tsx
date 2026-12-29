import type { LaunchAgentOption } from '@relay/shared';
import { ACTION_LABELS, MACHINE_SUFFIXES } from '../launcher-labels';
import { PickerSelect } from './PickerSelect';
import type { Picker } from './use-picker';

const LOADING = 'Načítavam…';
const LOAD_FAILED = 'Zoznam sa nepodarilo načítať';
const UNAVAILABLE = 'Nedostupné';

const agentKey = ({ instanceId, model }: LaunchAgentOption): string =>
  JSON.stringify([instanceId, model]);

const emptyText = (
  { catalog, loading }: Picker,
  field: 'projects' | 'agents' | 'actions',
  text: string,
): string => {
  if (catalog === null) {
    return loading ? LOADING : UNAVAILABLE;
  }
  return catalog[field] === null ? LOAD_FAILED : text;
};

const machinesEmptyText = ({ loading, failure, error }: Picker): string => {
  if (loading) {
    return LOADING;
  }
  return failure === null && error === null ? 'Žiadny stroj nie je dostupný' : UNAVAILABLE;
};

export interface PickerFieldsProps {
  readonly picker: Picker;
  readonly disabled: boolean;
}

export function PickerFields({ picker, disabled: isLocked }: PickerFieldsProps) {
  const disabled = isLocked || picker.refreshing;
  const { catalog, machines, proposal } = picker;
  const projects = catalog?.projects ?? [];
  const agents = catalog?.agents ?? [];
  const actions = catalog?.actions ?? [];
  const agent = proposal?.choice.agent ?? null;
  return (
    <div className="lch-flds">
      <PickerSelect
        label="Projekt"
        options={projects.map(({ projectId, title }) => ({ value: projectId, label: title }))}
        value={proposal?.choice.project?.projectId ?? null}
        emptyText={emptyText(picker, 'projects', 'Na tomto stroji nie je žiadny projekt')}
        disabled={disabled}
        onChange={(value) => {
          const project = projects.find(({ projectId }) => projectId === value) ?? null;
          picker.choose('project', { project });
        }}
      />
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
        options={agents.map((option) => ({ value: agentKey(option), label: option.label }))}
        value={agent === null ? null : agentKey(agent)}
        emptyText={emptyText(picker, 'agents', 'Na tomto stroji nie je dostupný žiadny agent')}
        disabled={disabled}
        onChange={(value) => {
          picker.choose('agent', {
            agent: agents.find((option) => agentKey(option) === value) ?? null,
          });
        }}
      />
      <PickerSelect
        label="Čo spraviť"
        options={actions.map((action) => ({ value: action, label: ACTION_LABELS[action] }))}
        value={proposal?.choice.action ?? null}
        emptyText={emptyText(picker, 'actions', 'Prihlásenie nepovoľuje žiadnu akciu')}
        disabled={disabled}
        onChange={(value) => {
          picker.choose('action', { action: actions.find((action) => action === value) ?? null });
        }}
      />
    </div>
  );
}
