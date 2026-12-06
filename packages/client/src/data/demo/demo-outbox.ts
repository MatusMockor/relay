import type { SendBody, SendResponse } from '@relay/shared';

export type DemoOutbox = (body: SendBody) => Promise<void>;

export const acceptingOutbox: DemoOutbox = () => Promise.resolve();

export const sendThroughOutbox =
  (outbox: DemoOutbox, store: (body: SendBody) => Promise<SendResponse>) =>
  async (body: SendBody): Promise<SendResponse> => {
    await outbox(body);
    return store(body);
  };
