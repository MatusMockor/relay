import type { RawMessage, RemoteBodyText } from '../../model/remote-mail';
import type { MailProvider } from '../../ports/mail-provider';
import {
  type RemoteCopyLocation,
  readVerified,
  readVerifiedMessage,
} from '../shared/verified-message-read';

export type RemoteBodyResponse =
  | { readonly kind: 'source'; readonly raw: RawMessage }
  | RemoteBodyText;

export type RemoteBodyRead = (
  provider: MailProvider,
  location: RemoteCopyLocation,
) => Promise<RemoteBodyResponse | null>;

export const fullSourceRead: RemoteBodyRead = async (provider, location) => {
  const raw = await readVerifiedMessage(provider, location);
  return raw === null ? null : { kind: 'source', raw };
};

export const boundedTextRead =
  (maxBytes: number): RemoteBodyRead =>
  (provider, location) =>
    readVerified(provider, location, () =>
      provider.fetchBodyText(location.path, location.uid, { maxBytes }),
    );

export const remoteBodyReadOf = (maxBytes: number | null): RemoteBodyRead =>
  maxBytes === null ? fullSourceRead : boundedTextRead(maxBytes);
