import type { LaunchFolder, LaunchProject } from '../contract';
import { pathSegments } from './project-match';

const TAIL_SEGMENTS = 2;

const pathTail = (path: string): string => {
  const segments = pathSegments(path);
  const tail = segments.slice(-TAIL_SEGMENTS).join('/');
  return segments.length > TAIL_SEGMENTS ? `…/${tail}` : `/${tail}`;
};

export const WHOLE_PROJECT_LABEL = 'Celý projekt';

export const projectTitle = ({
  isScratch,
  title,
}: Pick<LaunchProject, 'isScratch' | 'title'>): string => (isScratch ? 'Bez projektu' : title);

export const projectDescription = (project: LaunchProject): string | null => {
  const { folders, isScratch, repositoryKey, workspaceRoot } = project;
  if (isScratch) {
    return null;
  }
  const place = repositoryKey ?? (workspaceRoot === null ? null : pathTail(workspaceRoot));
  const parts = [...(folders.length === 0 ? [] : [`Priečinky: ${folders.length}`]), place];
  return parts.filter((part) => part !== null).join(' - ') || null;
};

export const folderDescription = (
  { workspaceRoot }: LaunchProject,
  { path }: LaunchFolder,
): string => {
  const root = pathSegments(workspaceRoot);
  const segments = pathSegments(path);
  const isInside = root.length > 0 && root.every((segment, index) => segment === segments[index]);
  const inside = isInside ? segments.slice(root.length).join('/') : '';
  return inside === '' ? pathTail(path) : inside;
};
