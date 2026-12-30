import type { AgentRun } from '@relay/shared';

export interface T3Thread {
  readonly runId: string | null;
  readonly url: string;
}

const THREAD_PATH = /\/threads\/([^/]+)\/([^/]+)\/?$/;

export const t3RunId = (thread: {
  readonly environmentId: string;
  readonly threadId: string;
}): string => `${thread.environmentId}/${thread.threadId}`;

export const t3ThreadAt = (url: string): T3Thread => {
  const [, environmentId, threadId] = THREAD_PATH.exec(new URL(url).pathname) ?? [];
  if (environmentId === undefined || threadId === undefined) {
    return { runId: null, url };
  }
  return {
    runId: t3RunId({
      environmentId: decodeURIComponent(environmentId),
      threadId: decodeURIComponent(threadId),
    }),
    url,
  };
};

export const isRunOf =
  ({ runId }: T3Thread) =>
  ({ source, id }: AgentRun): boolean =>
    source === 't3' && id === runId;
