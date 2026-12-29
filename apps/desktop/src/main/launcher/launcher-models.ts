import {
  type AgentDirectory,
  type DefaultModelRepository,
  distinctModels,
  type LaunchAgent,
  type ModelReference,
  startingEnvironment,
} from '@relay/agent-launch';
import type { LauncherModels } from '@relay/shared/domain';
import { loaded } from './t3/loaded';
import { SIGN_IN_REQUIRED } from './t3/t3-failure';

export interface AgentDirectorySource {
  current(): Promise<{ readonly directory: AgentDirectory } | null>;
}

export interface LauncherModelDeskDeps {
  readonly runtimes: AgentDirectorySource;
  readonly defaultModels: DefaultModelRepository;
}

const agentsOf = async (
  directory: AgentDirectory,
  wanted: readonly ModelReference[],
): Promise<LaunchAgent[]> => {
  const environmentId = startingEnvironment(await directory.machines(), null);
  return environmentId === null ? [] : directory.agents(environmentId, wanted);
};

export class LauncherModelDesk {
  constructor(private readonly deps: LauncherModelDeskDeps) {}

  defaultModel(): Promise<ModelReference | null> {
    return this.deps.defaultModels.find();
  }

  async setDefaultModel(model: ModelReference): Promise<ModelReference> {
    await this.deps.defaultModels.save(model);
    return model;
  }

  async offered(): Promise<LauncherModels> {
    const { defaultModels, runtimes } = this.deps;
    const runtime = await runtimes.current();
    if (runtime === null) {
      return { agents: null, failure: SIGN_IN_REQUIRED };
    }
    const wanted = await defaultModels.find();
    const { failure, value } = await loaded(
      agentsOf(runtime.directory, wanted === null ? [] : [wanted]),
    );
    return { agents: value && distinctModels(value), failure };
  }
}
