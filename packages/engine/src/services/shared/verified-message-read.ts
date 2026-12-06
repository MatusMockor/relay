import type { Message } from '@relay/shared/domain';
import { ProviderReadInterruptedError } from '../../errors';
import type { RawMessage, RawMessageReadOptions } from '../../model/remote-mail';
import type { MailProvider } from '../../ports/mail-provider';
import type { SyncStateRepository } from '../../ports/sync-state-repository';
import type { LocatedPlacement } from './placement-locations';
import { reachable } from './provider-reachability';

export interface RemoteCopyLocation {
  readonly path: string;
  readonly uid: number;
  readonly uidValidity: number;
}

const readAt = async <Result>(
  provider: MailProvider,
  location: RemoteCopyLocation,
  read: () => Promise<Result | null>,
): Promise<Result | null> => {
  const status = await provider.status(location.path);
  if (status.uidValidity !== location.uidValidity) {
    return null;
  }
  return read();
};

export const readReachable = async <Result>(
  provider: MailProvider,
  read: () => Promise<Result | null>,
): Promise<Result | null> => {
  try {
    return await read();
  } catch (error) {
    if (error instanceof ProviderReadInterruptedError) {
      throw error;
    }
    if (await reachable(provider)) {
      return null;
    }
    throw error;
  }
};

export const readVerified = <Result>(
  provider: MailProvider,
  location: RemoteCopyLocation,
  read: () => Promise<Result | null>,
): Promise<Result | null> => readReachable(provider, () => readAt(provider, location, read));

export const readVerifiedMessage = (
  provider: MailProvider,
  location: RemoteCopyLocation,
  options?: RawMessageReadOptions,
): Promise<RawMessage | null> =>
  readVerified(provider, location, () =>
    provider.fetchMessage(location.path, location.uid, options),
  );

export const copyLocationOf = async (
  syncStates: SyncStateRepository,
  { placement, mailbox }: LocatedPlacement,
): Promise<RemoteCopyLocation | null> => {
  const state = await syncStates.find(mailbox.id);
  if (state === null) {
    return null;
  }
  return { path: mailbox.path, uid: placement.uid, uidValidity: state.uidValidity };
};

export const sameMessageId = (
  message: Pick<Message, 'messageIdHeader'>,
  parsed: { readonly messageIdHeader: string | null },
): boolean =>
  message.messageIdHeader === null || parsed.messageIdHeader === message.messageIdHeader;
