import type { T3Client, T3Project, T3ProjectPage } from '../ports';

const PAGE_SIZE = 100;

const isUsable = (project: T3Project): boolean =>
  (project.deletedAt ?? null) === null && (project.archivedAt ?? null) === null;

const nextAfter = (current: number, next: number | null): number | null =>
  next !== null && next > current ? next : null;

export const loadProjects = async (
  client: T3Client,
  environmentId: string | undefined,
): Promise<T3Project[]> => {
  const byId = new Map<string, T3Project>();
  const target = environmentId === undefined ? {} : { environmentId };
  let cursor: number | null = 0;
  while (cursor !== null) {
    const result: T3ProjectPage = await client.projects({ ...target, cursor, limit: PAGE_SIZE });
    for (const project of result.projects) {
      byId.set(project.id, project);
    }
    cursor = nextAfter(cursor, result.nextCursor);
  }
  return [...byId.values()].filter(isUsable);
};
