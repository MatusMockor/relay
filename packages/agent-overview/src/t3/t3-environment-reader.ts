import type { AgentRun } from '@relay/shared/domain';
import type { T3FinishTimes } from './t3-finish-times';
import type { T3McpClient } from './t3-mcp-client';
import {
  T3_ACTIVE_STATUSES,
  T3_FINISHED_STATUSES,
  type T3RunContext,
  toT3Run,
} from './t3-run-mapper';
import { T3ProjectPageSchema, type T3Thread, T3ThreadPageSchema } from './t3-schemas';

const PAGE_SIZE = 100;
const MAX_PAGES = 5;

export interface T3Environment {
  readonly environmentId: string;
  readonly machine: string | null;
  readonly isLinked: boolean;
}

interface Page<Item> {
  readonly items: readonly Item[];
  readonly nextCursor: number | null;
}

const readPages = async <Item>(
  read: (cursor: number) => Promise<Page<Item>>,
): Promise<{ items: Item[]; isComplete: boolean }> => {
  const items: Item[] = [];
  let cursor = 0;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { items: next, nextCursor } = await read(cursor);
    items.push(...next);
    if (nextCursor === null) {
      return { items, isComplete: true };
    }
    cursor = nextCursor;
  }
  return { items, isComplete: false };
};

export class T3EnvironmentReader {
  constructor(
    private readonly client: T3McpClient,
    private readonly context: Pick<T3RunContext, 'webUrl' | 'now'>,
    private readonly finishTimes: T3FinishTimes,
  ) {}

  async read(
    environment: T3Environment,
    signal: AbortSignal,
  ): Promise<{ runs: AgentRun[]; isComplete: boolean }> {
    const target = environment.isLinked ? { environmentId: environment.environmentId } : {};
    const [projects, active, finished] = await Promise.all([
      this.projects(target, signal),
      this.threads({ ...target, statuses: T3_ACTIVE_STATUSES }, signal),
      this.threads(
        { ...target, statuses: T3_FINISHED_STATUSES, settled: false, snoozed: false },
        signal,
      ),
    ]);
    const settled = this.finishTimes.settle(environment.environmentId, finished.items);
    const threads = new Map(
      [...settled, ...active.items].map((thread) => [thread.threadId, thread]),
    );
    const context = { ...this.context, ...environment, projects };
    return {
      runs: [...threads.values()]
        .map((thread) => toT3Run(thread, context))
        .filter((run) => run !== null),
      isComplete: active.isComplete && finished.isComplete,
    };
  }

  private async projects(
    target: Readonly<Record<string, unknown>>,
    signal: AbortSignal,
  ): Promise<ReadonlyMap<string, string>> {
    const { items } = await readPages(async (cursor) => {
      const page = await this.client.call(
        't3_project_list',
        { ...target, cursor, limit: PAGE_SIZE },
        T3ProjectPageSchema,
        signal,
      );
      return { items: page.projects, nextCursor: page.nextCursor };
    });
    return new Map(items.map((project) => [project.id, project.title]));
  }

  private threads(
    filter: Readonly<Record<string, unknown>>,
    signal: AbortSignal,
  ): Promise<{ items: T3Thread[]; isComplete: boolean }> {
    return readPages(async (cursor) => {
      const page = await this.client.call(
        't3_thread_list',
        { ...filter, allProjects: true, includeSubagents: false, cursor, limit: PAGE_SIZE },
        T3ThreadPageSchema,
        signal,
      );
      return { items: page.threads, nextCursor: page.nextCursor };
    });
  }
}
