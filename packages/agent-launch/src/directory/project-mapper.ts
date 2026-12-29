import type { LaunchProject } from '../contract';
import type { T3Project } from '../ports';

const SCRATCH_ROOT = /[\\/]\.t3[\\/]scratch[\\/]*$/;

const updatedTime = (project: T3Project): number => Date.parse(project.updatedAt ?? '') || 0;

export const toLaunchProject = (environmentId: string, project: T3Project): LaunchProject => {
  const workspaceRoot = project.workspaceRoot ?? null;
  const isScratch = workspaceRoot !== null && SCRATCH_ROOT.test(workspaceRoot);
  const folders = isScratch ? [] : (project.trackedFolders ?? []);
  return {
    environmentId,
    projectId: project.id,
    title: project.title,
    repositoryKey: project.repositoryIdentity?.canonicalKey ?? null,
    workspaceRoot,
    folders: folders.map(({ path, name }) => ({ path, name })),
    isScratch,
    updatedAt: project.updatedAt ?? null,
  };
};

export const toLaunchProjects = (environmentId: string, projects: T3Project[]): LaunchProject[] =>
  projects
    .toSorted((left, right) => updatedTime(right) - updatedTime(left))
    .map((project) => toLaunchProject(environmentId, project));
