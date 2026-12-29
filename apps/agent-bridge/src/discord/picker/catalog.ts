import type {
  AgentAction,
  AgentDirectory,
  LaunchAgent,
  LaunchMachine,
  LaunchProject,
} from '@relay/agent-launch';
import { summarizeFailure, type DiscordLog } from '../log';
import { loadFailureOf } from './load-failure';
import { optionValueOf } from './option-value';

export interface PickerCatalog {
  machines: LaunchMachine[];
  environmentId: string;
  projects: LaunchProject[] | null;
  agents: LaunchAgent[] | null;
  actions: AgentAction[] | null;
}

const ACTION_ORDER: readonly AgentAction[] = ['check', 'propose', 'fix'];

const updatedAt = (project: LaunchProject): number => {
  const time = Date.parse(project.updatedAt ?? '');
  return Number.isNaN(time) ? 0 : time;
};

const newestFirst = (left: LaunchProject, right: LaunchProject): number =>
  updatedAt(right) - updatedAt(left);

const unique = <Item>(items: readonly Item[], valueOf: (item: Item) => string): Item[] => [
  ...new Map(items.map((item) => [valueOf(item), item])).values(),
];

export class CatalogLoader {
  constructor(
    private readonly directory: AgentDirectory,
    private readonly log: DiscordLog,
  ) {}

  async machines(): Promise<LaunchMachine[]> {
    return unique(await this.directory.machines(), optionValueOf.machine);
  }

  async load(machines: LaunchMachine[], environmentId: string): Promise<PickerCatalog> {
    const [projects, agents, actions] = await Promise.all([
      this.loaded(() => this.directory.projects(environmentId)),
      this.loaded(() => this.directory.agents(environmentId)),
      this.loaded(() => this.directory.allowedActions(environmentId)),
    ]);
    return {
      machines,
      environmentId,
      projects: projects && unique(projects, optionValueOf.project).sort(newestFirst),
      agents: agents && unique(agents, optionValueOf.agent),
      actions: actions && ACTION_ORDER.filter((action) => actions.includes(action)),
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
