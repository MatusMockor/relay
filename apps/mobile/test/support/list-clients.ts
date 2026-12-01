import type { MailClient, ThreadListParams } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import type { ThreadPage } from '@relay/shared';

export interface ListClient {
  readonly base: MailClient;
  readonly client: MailClient;
  readonly calls: ThreadListParams[];
}

type ListThreads = MailClient['listThreads'];

export const listClient = (
  wrap: (list: ListThreads) => ListThreads = (list) => list,
): ListClient => {
  const base = createDemoMailClient();
  const calls: ThreadListParams[] = [];
  const list = wrap((params) => base.listThreads(params));
  return {
    base,
    calls,
    client: {
      ...base,
      listThreads: (params): Promise<ThreadPage> => {
        calls.push(params);
        return list(params);
      },
    },
  };
};

const isMailList = ({ view }: ThreadListParams): boolean => view !== 'tasks';

export const pagedBy =
  (limit: number, pages: (params: ThreadListParams) => boolean = isMailList) =>
  (list: ListThreads): ListThreads =>
  (params) =>
    list(pages(params) ? { ...params, limit } : params);

export interface Gate {
  open: boolean;
}

export const failingUntil =
  (gate: Gate, message: string, fails: (params: ThreadListParams) => boolean = isMailList) =>
  (list: ListThreads): ListThreads =>
  (params) =>
    !gate.open && fails(params) ? Promise.reject(new Error(message)) : list(params);

export interface Hold {
  readonly released: Promise<void>;
  readonly release: () => void;
}

export const hold = (): Hold => {
  let release: () => void = () => undefined;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  return {
    released,
    release: () => {
      release();
    },
  };
};

export const heldBy =
  ({ released }: Hold, holds: (params: ThreadListParams) => boolean) =>
  (list: ListThreads): ListThreads =>
  async (params) => {
    if (holds(params)) {
      await released;
    }
    return list(params);
  };
