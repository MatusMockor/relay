import type {
  AgentAction,
  LaunchAgent,
  LaunchFolder,
  LaunchProject,
  ModelReference,
} from '../contract';
import { proposeModelOf } from './model-choice';
import type { ChoiceProposal, PickedChoice, PickerField } from './picked-choice';

const changed = (
  { choice, replaced }: ChoiceProposal,
  fields: readonly PickerField[],
  change: Partial<PickedChoice>,
): ChoiceProposal => ({
  choice: { ...choice, ...change },
  replaced: replaced.filter((field) => !fields.includes(field)),
});

export const changeProject = (proposal: ChoiceProposal, project: LaunchProject): ChoiceProposal => {
  if (project.projectId === proposal.choice.project?.projectId) {
    return changed(proposal, ['project'], { project });
  }
  return changed(proposal, ['project', 'folder'], {
    project,
    folder: null,
    isFolderUnconfirmed: false,
  });
};

export const changeFolder = (
  proposal: ChoiceProposal,
  folder: LaunchFolder | null,
): ChoiceProposal => changed(proposal, ['folder'], { folder, isFolderUnconfirmed: false });

export const changeModel = (proposal: ChoiceProposal, agent: LaunchAgent): ChoiceProposal =>
  changed(proposal, ['model'], { agent });

export const changeAgent = (
  proposal: ChoiceProposal,
  agents: readonly LaunchAgent[],
  agent: LaunchAgent,
  defaultModel: ModelReference | null,
): ChoiceProposal => {
  if (agent.instanceId === proposal.choice.agent?.instanceId) {
    return changed(proposal, ['agent'], {});
  }
  const proposed = proposeModelOf(agents, agent, defaultModel) ?? agent;
  return changed(proposal, ['agent', 'model'], { agent: proposed });
};

export const changeAction = (proposal: ChoiceProposal, action: AgentAction): ChoiceProposal =>
  changed(proposal, ['action'], { action });
