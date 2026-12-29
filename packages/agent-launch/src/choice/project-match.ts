import type { LaunchProject } from '../contract';

const SEPARATORS = /[\\/]+/;

export const pathSegments = (path: string | null): string[] =>
  (path ?? '').split(SEPARATORS).filter((segment) => segment !== '');

const isSameFolderName = (left: LaunchProject, right: LaunchProject): boolean =>
  left.title === right.title &&
  pathSegments(left.workspaceRoot).at(-1) === pathSegments(right.workspaceRoot).at(-1);

export const onlyOne = <Item>(items: readonly Item[]): Item | null =>
  items.length === 1 ? (items[0] ?? null) : null;

export const sameProjectIn = (
  projects: readonly LaunchProject[],
  wanted: LaunchProject,
): LaunchProject | null => {
  const { isScratch, repositoryKey } = wanted;
  const candidates = projects.filter(
    (project) => project.isScratch === isScratch && project.repositoryKey === repositoryKey,
  );
  const isIdentified = isScratch || repositoryKey !== null;
  const byIdentity = isIdentified ? onlyOne(candidates) : null;
  return byIdentity ?? onlyOne(candidates.filter((project) => isSameFolderName(project, wanted)));
};
