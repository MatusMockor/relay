import type {
  AgentAction,
  AgentDirectory,
  LaunchAgent,
  LaunchProject,
  MachineReport,
  MachineReporter,
  ModelReference,
  ProjectAccess,
} from '@relay/agent-launch';
import { summarizeFailure, type DiscordLog } from '../log';
import { loadFailureOf } from './load-failure';
import { optionValueOf } from './option-value';

export interface PickerCatalog extends MachineReport {
  environmentId: string;
  projects: LaunchProject[] | null;
  agents: LaunchAgent[] | null;
  actions: AgentAction[] | null;
  canAddProjects: boolean | null;
}

const ACTION_ORDER: readonly AgentAction[] = ['check', 'propose', 'fix'];

const updatedAt = (project: LaunchProject): number => {
  const time = Date.parse(project.updatedAt ?? '');
  return Number.isNaN(time) ? 0 : time;
};

const scratchLast = (left: LaunchProject, right: LaunchProject): number =>
  Number(left.isScratch) - Number(right.isScratch);

const newestFirst = (left: LaunchProject, right: LaunchProject): number =>
  scratchLast(left, right) || updatedAt(right) - updatedAt(left);

const unique = <Item>(items: readonly Item[], valueOf: (item: Item) => string): Item[] => [
  ...new Map(items.map((item) => [valueOf(item), item])).values(),
];

export const orderedProjects = (projects: readonly LaunchProject[]): LaunchProject[] =>
  unique(projects, optionValueOf.project).sort(newestFirst);

const withoutDuplicates = ({ certainty, machines }: MachineReport): MachineReport => ({
  certainty,
  machines: unique(machines, optionValueOf.machine),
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
      agents: agents && unique(agents, optionValueOf.model),
      actions: actions && ACTION_ORDER.filter((action) => actions.includes(action)),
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
