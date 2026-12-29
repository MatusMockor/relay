import type { LaunchProject } from '../contract';

const SEPARATORS = /[\\/]+/;

export const pathSegments = (path: string | null): string[] =>
  (path ?? '').split(SEPARATORS).filter((segment) => segment !== '');

const isSameFolderName = (left: LaunchProject, right: LaunchProject): boolean =>
  left.title === right.title &&
  pathSegments(left.workspaceRoot).at(-1) === pathSegments(right.workspaceRoot).at(-1);

export const sameProjectIn = (
  projects: readonly LaunchProject[],
  wanted: LaunchProject,
): LaunchProject | null => {
  const candidates = projects.filter(({ isScratch }) => isScratch === wanted.isScratch);
  if (wanted.isScratch) {
    return candidates[0] ?? null;
  }
  const { repositoryKey, title } = wanted;
  if (repositoryKey === null) {
    return candidates.find((project) => isSameFolderName(project, wanted)) ?? null;
  }
  const checkouts = candidates.filter((project) => project.repositoryKey === repositoryKey);
  return checkouts.find((project) => project.title === title) ?? checkouts[0] ?? null;
};
