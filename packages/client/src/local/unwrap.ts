import type { IpcResult } from '@relay/shared';
import { MailClientError } from '../data/errors';

export const unwrap = async <T>(result: Promise<IpcResult<T>>): Promise<T> => {
  const settled = await result;
  if (!settled.ok) {
    throw new MailClientError(settled.error);
  }
  return settled.data;
};
