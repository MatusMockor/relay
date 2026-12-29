import type { LauncherCatalog, LauncherFailure, LauncherMachines } from '@relay/shared/domain';
import { SIGN_IN_REQUIRED, toLauncherFailure } from './t3/t3-failure';
import type { T3Runtimes } from './t3/t3-runtimes';

interface Loaded<Value> {
  readonly value: Value | null;
  readonly failure: LauncherFailure | null;
}

const loaded = async <Value>(reading: Promise<Value>): Promise<Loaded<Value>> => {
  try {
    return { value: await reading, failure: null };
  } catch (error) {
    return { value: null, failure: toLauncherFailure(error) };
  }
};

export class LauncherCatalogReader {
  constructor(private readonly runtimes: T3Runtimes) {}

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

  async read(environmentId: string): Promise<LauncherCatalog> {
    const runtime = await this.runtimes.current();
    if (runtime === null) {
      return {
        environmentId,
        projects: null,
        agents: null,
        actions: null,
        failure: SIGN_IN_REQUIRED,
      };
    }
    const { directory } = runtime;
    const [projects, agents, actions] = await Promise.all([
      loaded(directory.projects(environmentId)),
      loaded(directory.agents(environmentId)),
      loaded(directory.allowedActions(environmentId)),
    ]);
    return {
      environmentId,
      projects: projects.value,
      agents: agents.value,
      actions: actions.value,
      failure: projects.failure ?? agents.failure ?? actions.failure,
    };
  }
}
