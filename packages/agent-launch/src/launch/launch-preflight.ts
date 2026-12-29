import {
  ACTION_PLANS,
  type ActionPlan,
  providerOffers,
  providerSupports,
} from '../access/action-plan';
import { allowsMode, lowestMode, parseGrantedMode } from '../access/granted-mode';
import { folderByPath, needsFolder } from '../choice';
import type { LaunchChoice, LaunchFolder, LaunchProject } from '../contract';
import { toLaunchProject } from '../directory/project-mapper';
import { loadProjects } from '../directory/project-pages';
import type { SessionSource, T3Client, T3EnvironmentLink, T3GrantedMode } from '../ports';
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
  constructor(
    private readonly client: T3Client,
    private readonly sessions: SessionSource,
  ) {}

  async check(choice: LaunchChoice): Promise<LaunchTarget> {
    const session = await this.sessions.current();
    if (choice.environmentId === session.environmentId) {
      return this.checkEnvironment(choice, undefined, session.grantedMode);
    }
    const link = await this.reachableLink(choice.environmentId);
    const granted = lowestMode(session.grantedMode, parseGrantedMode(link.access));
    return this.checkEnvironment(choice, choice.environmentId, granted);
  }

  private async reachableLink(environmentId: string): Promise<T3EnvironmentLink> {
    const { links } = await this.client.environmentLinks();
    const link = links.find((candidate) => candidate.environmentId === environmentId);
    if (link === undefined) {
      throw new LaunchRefusal('unavailable', 'Vybraný počítač už nie je prepojený s T3 Code.');
    }
    if (link.status === 'expired') {
      throw new LaunchRefusal(
        'machine-expired',
        `Prepojenie s počítačom ${link.label} vypršalo. Treba ho v T3 Code prepojiť znova.`,
      );
    }
    if (link.status === 'unreachable') {
      throw new LaunchRefusal(
        'machine-offline',
        `Počítač ${link.label} je offline. Vlákno sa nespustilo.`,
      );
    }
    return link;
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
