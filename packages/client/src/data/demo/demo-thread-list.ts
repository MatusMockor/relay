import type { MailClient, ThreadListParams } from '../MailClient';
import { queryThreads } from './demo-query';
import type { DemoState } from './demo-state';

export interface DemoThreadListOptions {
  readonly gate?: (params: ThreadListParams) => Promise<void> | undefined;
}

export const createDemoThreadList = (
  state: DemoState,
  options: DemoThreadListOptions = {},
): Pick<MailClient, 'listThreads'> => ({
  listThreads: (params) => {
    const gate = options.gate?.(params);
    if (gate === undefined) {
      return Promise.resolve(queryThreads(state, params));
    }
    return gate.then(() => queryThreads(state, params));
  },
});
