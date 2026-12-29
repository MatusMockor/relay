import {
  ACTION_PLANS,
  type ActionPlan,
  providerOffers,
  providerSupports,
} from '../access/action-plan';
import { EnvironmentAccess } from '../access/environment-access';
import { allowsMode, lowestMode } from '../access/granted-mode';
import { folderByPath, needsFolder } from '../choice';
import type { LaunchChoice, LaunchFolder, LaunchProject } from '../contract';
import { toLaunchProject } from '../directory/project-mapper';
import { loadProjects } from '../directory/project-pages';
import type { SessionSource, T3Client, T3GrantedMode } from '../ports';
import { LaunchRefusal } from './launch-failure';

export interface LaunchTarget {
  remoteEnvironmentId: string | undefined;
  projectTitle: string;
  folder: LaunchFolder | null;
  plan: ActionPlan;
}

const checkedFolder = (project: LaunchProject, choice: LaunchChoice): LaunchFolder | null => {
  const { action, folderPath } = choice;
  if (needsFolder(project, folderPath, action)) {
    throw new LaunchRefusal(
      'folder-required',
      'Projekt má viac repozitárov. Na opravu vyber konkrétny priečinok.',
    );
  }
  const folder = folderByPath(project, folderPath);
  if (folderPath !== null && folder === null) {
    throw new LaunchRefusal('folder-missing', 'Vybraný priečinok už v projekte nie je.');
  }
  return folder;
};

export class LaunchPreflight {
  private readonly access: EnvironmentAccess;

  constructor(
    private readonly client: T3Client,
    sessions: SessionSource,
  ) {
    this.access = new EnvironmentAccess(client, sessions);
  }

  async check(choice: LaunchChoice): Promise<LaunchTarget> {
    const { granted, remoteEnvironmentId } = await this.access.reach(choice.environmentId);
    return this.checkEnvironment(choice, remoteEnvironmentId, granted);
  }

  private async checkEnvironment(
    choice: LaunchChoice,
    remoteEnvironmentId: string | undefined,
    granted: T3GrantedMode,
  ): Promise<LaunchTarget> {
    const plan = ACTION_PLANS[choice.action];
    const [capabilities, projects] = await Promise.all([
      this.client.capabilities(
        remoteEnvironmentId === undefined ? {} : { environmentId: remoteEnvironmentId },
      ),
      loadProjects(this.client, remoteEnvironmentId),
    ]);
    if (!allowsMode(lowestMode(granted, capabilities.runtimeMode), plan.runtimeMode)) {
      throw new LaunchRefusal('access-denied', 'Prístup do T3 Code na túto akciu nestačí.');
    }
    const provider = capabilities.providers.find(
      ({ providerInstanceId }) => providerInstanceId === choice.instanceId,
    );
    if (provider === undefined || !providerSupports(provider, plan.runtimeMode)) {
      throw new LaunchRefusal(
        'agent-unavailable',
        'Vybraný agent teraz nie je dostupný alebo túto akciu nepodporuje.',
      );
    }
    if (!providerOffers(provider, choice.model)) {
      throw new LaunchRefusal('agent-unavailable', 'Vybraný model už nie je v ponuke.');
    }
    const project = projects.find(({ id }) => id === choice.projectId);
    if (project === undefined) {
      throw new LaunchRefusal('project-missing', 'Vybraný projekt v T3 Code už nie je.');
    }
    const folder = checkedFolder(toLaunchProject(choice.environmentId, project), choice);
    return { remoteEnvironmentId, projectTitle: project.title, folder, plan };
  }
}
