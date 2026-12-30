import { distinctModels, orderedActions, orderedProjects } from '@relay/agent-launch';
import type { LauncherCatalog, LauncherCatalogInput, LauncherMachines } from '@relay/shared/domain';
import { loaded } from './t3/loaded';
import { SIGN_IN_REQUIRED, toLauncherFailure } from './t3/t3-failure';
import type { T3RuntimeSource } from './t3/t3-runtimes';

export class LauncherCatalogReader {
  constructor(private readonly runtimes: T3RuntimeSource) {}

  async refreshMachines(): Promise<LauncherMachines> {
    const runtime = await this.runtimes.current();
    if (runtime === null) {
      return { status: 'failed', ...SIGN_IN_REQUIRED };
    }
    try {
      return { status: 'ready', ...(await runtime.directory.refreshMachines()) };
    } catch (error) {
      return { status: 'failed', ...toLauncherFailure(error) };
    }
  }

  async read({ environmentId, wanted }: LauncherCatalogInput): Promise<LauncherCatalog> {
    const runtime = await this.runtimes.current();
    if (runtime === null) {
      return {
        environmentId,
        projects: null,
        agents: null,
        actions: null,
        canAddProjects: false,
        failure: SIGN_IN_REQUIRED,
      };
    }
    const { directory } = runtime;
    const [projects, agents, actions, adding] = await Promise.all([
      loaded(directory.projects(environmentId)),
      loaded(directory.agents(environmentId, wanted)),
      loaded(directory.allowedActions(environmentId)),
      loaded(directory.canAddProjects(environmentId)),
    ]);
    return {
      environmentId,
      projects: projects.value && orderedProjects(projects.value),
      agents: agents.value && distinctModels(agents.value),
      actions: actions.value && orderedActions(actions.value),
      canAddProjects: adding.value === true,
      failure: projects.failure ?? agents.failure ?? actions.failure,
    };
  }
}
