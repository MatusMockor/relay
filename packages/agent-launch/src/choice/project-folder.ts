import type { AgentAction, LaunchFolder, LaunchProject } from '../contract';

export const needsFolder = (
  project: Pick<LaunchProject, 'folders' | 'repositoryKey'>,
  folderPath: string | null,
  action: AgentAction | null,
): boolean =>
  action === 'fix' &&
  folderPath === null &&
  project.repositoryKey === null &&
  project.folders.length > 1;

export const folderByPath = (
  { folders }: Pick<LaunchProject, 'folders'>,
  path: string | null,
): LaunchFolder | null => folders.find((folder) => folder.path === path) ?? null;

export const folderByName = (
  { folders }: Pick<LaunchProject, 'folders'>,
  name: string,
): LaunchFolder | null => {
  const named = folders.filter((folder) => folder.name === name);
  return named.length === 1 ? (named[0] ?? null) : null;
};
