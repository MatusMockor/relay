import type { MailClient } from '@relay/client';
import type { ThreadPage } from '@relay/shared';
import { isNextPage } from './list-paging-hook';

type ListThreads = MailClient['listThreads'];

interface Waiting {
  readonly pass: () => void;
  readonly fail: (message: string) => void;
}

export const heldPagesOf = (view: string) => {
  const waiting: Waiting[] = [];
  const wrap =
    (list: ListThreads): ListThreads =>
    (params) => {
      if (!isNextPage(params) || params.view !== view) {
        return list(params);
      }
      return new Promise<ThreadPage>((resolve, reject) => {
        waiting.push({
          pass: () => {
            resolve(list(params));
          },
          fail: (message) => {
            reject(new Error(message));
          },
        });
      });
    };
  return {
    wrap,
    pass: (): void => {
      waiting.shift()?.pass();
    },
    fail: (message: string): void => {
      waiting.shift()?.fail(message);
    },
  };
};
