import { orderedProjects } from '@relay/agent-launch';
import type {
  LauncherAddedProject,
  LauncherNewProject,
  LauncherProjects,
  LauncherProjectsInput,
} from '@relay/shared/domain';
import { SIGN_IN_REQUIRED, toLauncherFailure } from './t3/t3-failure';
import type { T3RuntimeSource } from './t3/t3-runtimes';

export class LauncherProjectDesk {
  constructor(private readonly runtimes: T3RuntimeSource) {}

  async refresh({ environmentId }: LauncherProjectsInput): Promise<LauncherProjects> {
    const runtime = await this.runtimes.current();
    if (runtime === null) {
      return { status: 'failed', ...SIGN_IN_REQUIRED };
    }
    try {
      const projects = await runtime.directory.refreshProjects(environmentId);
      return { status: 'ready', projects: orderedProjects(projects) };
    } catch (error) {
      return { status: 'failed', ...toLauncherFailure(error) };
    }
  }

  async add(project: LauncherNewProject): Promise<LauncherAddedProject> {
    const runtime = await this.runtimes.current();
    if (runtime === null) {
      return { status: 'failed', reason: 'sign-in-required' };
    }
    const outcome = await runtime.projects.add(project);
    if (outcome.status === 'failed') {
      return outcome;
    }
    return { ...outcome, projects: orderedProjects(outcome.projects) };
  }
}
