import {
  distinctMachines,
  distinctModels,
  orderedActions,
  orderedProjects,
  type AgentAction,
  type AgentDirectory,
  type LaunchAgent,
  type LaunchProject,
  type MachineReport,
  type MachineReporter,
  type ModelReference,
  type ProjectAccess,
} from '@relay/agent-launch';
import { summarizeFailure, type DiscordLog } from '../log';
import { loadFailureOf } from './load-failure';

export interface PickerCatalog extends MachineReport {
  environmentId: string;
  projects: LaunchProject[] | null;
  agents: LaunchAgent[] | null;
  actions: AgentAction[] | null;
  canAddProjects: boolean | null;
}

const withoutDuplicates = ({ certainty, machines }: MachineReport): MachineReport => ({
  certainty,
  machines: distinctMachines(machines),
});

export class CatalogLoader {
  constructor(
    private readonly directory: AgentDirectory & MachineReporter & ProjectAccess,
    private readonly log: DiscordLog,
  ) {}

  async machines(): Promise<MachineReport> {
    return withoutDuplicates(await this.directory.machineReport());
  }

  async refreshMachines(): Promise<MachineReport> {
    return withoutDuplicates(await this.directory.refreshMachines());
  }

  async load(
    { certainty, machines }: MachineReport,
    environmentId: string,
    wanted: readonly ModelReference[],
  ): Promise<PickerCatalog> {
    const [projects, agents, actions, canAddProjects] = await Promise.all([
      this.loaded(() => this.directory.projects(environmentId)),
      this.loaded(() => this.directory.agents(environmentId, wanted)),
      this.loaded(() => this.directory.allowedActions(environmentId)),
      this.loaded(() => this.directory.canAddProjects(environmentId)),
    ]);
    return {
      certainty,
      machines,
      environmentId,
      projects: projects && orderedProjects(projects),
      agents: agents && distinctModels(agents),
      actions: actions && orderedActions(actions),
      canAddProjects,
    };
  }

  private async loaded<Result>(read: () => Promise<Result>): Promise<Result | null> {
    try {
      return await read();
    } catch (error) {
      if (loadFailureOf(error) === 'sign-in-required') {
        throw error;
      }
      this.log.write({ event: 'directory-failed', failure: summarizeFailure(error) });
      return null;
    }
  }
}
