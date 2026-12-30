import { EnvironmentAccess, type ReachedEnvironment } from '../access/environment-access';
import { allowsMode, lowestMode } from '../access/granted-mode';
import type {
  AddProjectFailureReason,
  AddProjectOutcome,
  LaunchProject,
  NewProject,
  ProjectLists,
  ProjectRegistry,
} from '../contract';
import { LaunchRefusal, mayHaveRun } from '../launch/launch-failure';
import type { SessionSource, T3Client } from '../ports';
import { addProjectFailure } from './add-project-failure';
import { folderNameOf, isSameWorkspace, normalizeWorkspaceRoot } from './workspace-path';

export interface ProjectRegistrarOptions {
  client: T3Client;
  sessions: SessionSource;
  lists: ProjectLists;
}

const failed = (reason: AddProjectFailureReason): AddProjectOutcome => ({
  status: 'failed',
  reason,
});

const found = (
  status: 'added' | 'existing',
  projects: LaunchProject[],
  workspaceRoot: string,
): AddProjectOutcome | null => {
  const project = projects.find((item) => isSameWorkspace(item.workspaceRoot, workspaceRoot));
  return project === undefined ? null : { status, project, projects };
};

export class ProjectRegistrar implements ProjectRegistry {
  private readonly access: EnvironmentAccess;

  constructor(private readonly options: ProjectRegistrarOptions) {
    this.access = new EnvironmentAccess(options.client, options.sessions);
  }

  async add({ environmentId, workspaceRoot }: NewProject): Promise<AddProjectOutcome> {
    const path = normalizeWorkspaceRoot(workspaceRoot);
    if (path === null) {
      return failed('invalid-path');
    }
    try {
      const target = await this.access.reach(environmentId);
      const known = await this.lookUp('existing', environmentId, path);
      if (known !== null) {
        return known;
      }
      await this.requireFullAccess(target);
      return await this.create(environmentId, target.remoteEnvironmentId, path);
    } catch (error) {
      return failed(addProjectFailure(error));
    }
  }

  private async requireFullAccess({
    granted,
    remoteEnvironmentId,
  }: ReachedEnvironment): Promise<void> {
    const capabilities = await this.options.client.capabilities(
      remoteEnvironmentId === undefined ? {} : { environmentId: remoteEnvironmentId },
    );
    if (!allowsMode(lowestMode(granted, capabilities.runtimeMode), 'full-access')) {
      throw new LaunchRefusal('access-denied', 'Prístup do T3 Code na pridanie projektu nestačí.');
    }
  }

  private async create(
    environmentId: string,
    remoteEnvironmentId: string | undefined,
    path: string,
  ): Promise<AddProjectOutcome> {
    try {
      await this.options.client.createProject({
        ...(remoteEnvironmentId !== undefined && { environmentId: remoteEnvironmentId }),
        workspaceRoot: path,
        title: folderNameOf(path),
      });
    } catch (error) {
      return this.afterFailure(error, environmentId, path);
    }
    return this.lookUpAfterCreate(environmentId, path);
  }

  private async afterFailure(
    error: unknown,
    environmentId: string,
    path: string,
  ): Promise<AddProjectOutcome> {
    if (mayHaveRun(error)) {
      return this.lookUpAfterCreate(environmentId, path);
    }
    const reason = addProjectFailure(error);
    if (reason !== 'project-hidden') {
      return failed(reason);
    }
    return (await this.lookUp('existing', environmentId, path)) ?? failed(reason);
  }

  private async lookUpAfterCreate(environmentId: string, path: string): Promise<AddProjectOutcome> {
    try {
      return (await this.lookUp('added', environmentId, path)) ?? failed('uncertain');
    } catch {
      return failed('uncertain');
    }
  }

  private async lookUp(
    status: 'added' | 'existing',
    environmentId: string,
    path: string,
  ): Promise<AddProjectOutcome | null> {
    return found(status, await this.options.lists.refreshProjects(environmentId), path);
  }
}
