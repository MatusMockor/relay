import { MailClientError } from '@relay/client';
import type { IpcResult } from '@relay/shared';

export const unwrapIpc = async <T>(result: Promise<IpcResult<T>>): Promise<T> => {
  const settled = await result;
  if (!settled.ok) {
    throw new MailClientError(settled.error);
  }
  return settled.data;
};
