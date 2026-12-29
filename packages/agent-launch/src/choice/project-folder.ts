import type { AgentAction, LaunchFolder, LaunchProject } from '../contract';
import { onlyOne, pathSegments } from './project-match';

type FolderPlace = Pick<LaunchProject, 'workspaceRoot'>;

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

const placeInside = ({ workspaceRoot }: FolderPlace, { path }: LaunchFolder): string | null => {
  const root = pathSegments(workspaceRoot);
  const segments = pathSegments(path);
  const isInside = root.length > 0 && root.every((segment, index) => segment === segments[index]);
  return isInside ? segments.slice(root.length).join('/') : null;
};

export const sameFolderIn = (
  project: Pick<LaunchProject, 'folders' | 'workspaceRoot'>,
  from: FolderPlace,
  wanted: LaunchFolder,
): LaunchFolder | null => {
  const place = placeInside(from, wanted);
  return place === null
    ? null
    : onlyOne(project.folders.filter((folder) => placeInside(project, folder) === place));
};
