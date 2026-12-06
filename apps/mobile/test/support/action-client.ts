import type { MailClient } from '@relay/client';
import { createDemoMailClient, type DemoOutbox, type DemoState } from '@relay/client/demo';
import type { ThreadAction, ThreadId } from '@relay/shared';

export interface RecordedAction {
  readonly threadId: ThreadId;
  readonly action: ThreadAction;
}

export interface ActionClient {
  readonly base: MailClient;
  readonly client: MailClient;
  readonly calls: RecordedAction[];
  readonly types: () => ThreadAction['type'][];
}

export interface ActionClientOptions {
  readonly now?: () => Date;
  readonly state?: DemoState;
  readonly intercept?: (action: ThreadAction) => Promise<void>;
  readonly outbox?: DemoOutbox;
}

export const actionClient = ({
  now = () => new Date(),
  state,
  intercept = () => Promise.resolve(),
  outbox,
}: ActionClientOptions = {}): ActionClient => {
  const base = createDemoMailClient({ now, state, outbox });
  const calls: RecordedAction[] = [];
  return {
    base,
    calls,
    types: () => calls.map(({ action }) => action.type),
    client: {
      ...base,
      applyThreadAction: async (threadId, action) => {
        calls.push({ threadId, action });
        await intercept(action);
        return base.applyThreadAction(threadId, action);
      },
    },
  };
};

export const failingOn =
  (type: ThreadAction['type'], message: string) =>
  (action: ThreadAction): Promise<void> =>
    action.type === type ? Promise.reject(new Error(message)) : Promise.resolve();
