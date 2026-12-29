import type { T3Client, T3Project } from '../ports';

const PAGE_SIZE = 100;
const MAX_PAGES = 50;

const isUsable = (project: T3Project): boolean =>
  (project.deletedAt ?? null) === null && (project.archivedAt ?? null) === null;

export const loadProjects = async (
  client: T3Client,
  environmentId: string | undefined,
): Promise<T3Project[]> => {
  const byId = new Map<string, T3Project>();
  const target = environmentId === undefined ? {} : { environmentId };
  let cursor: number | null = 0;
  for (let page = 0; page < MAX_PAGES && cursor !== null; page += 1) {
    const result = await client.projects({ ...target, cursor, limit: PAGE_SIZE });
    for (const project of result.projects) {
      byId.set(project.id, project);
    }
    cursor = result.nextCursor;
  }
  return [...byId.values()].filter(isUsable);
};
