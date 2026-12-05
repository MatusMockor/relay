import type { RemoteBodyText } from '../../model/remote-mail';
import type { MailProvider } from '../../ports/mail-provider';
import {
  readReachable,
  readVerifiedMessage,
  type RemoteCopyLocation,
} from '../shared/verified-message-read';

export type RemoteBodyRead = (
  provider: MailProvider,
  location: RemoteCopyLocation,
) => Promise<RemoteBodyText | null>;

export const fullSourceRead: RemoteBodyRead = async (provider, location) => {
  const raw = await readVerifiedMessage(provider, location);
  return raw === null ? null : { kind: 'source', source: raw.source, bytes: raw.source.byteLength };
};

export const boundedTextRead =
  (maxBytes: number): RemoteBodyRead =>
  (provider, { path, uid, uidValidity }) =>
    readReachable(provider, () => provider.fetchBodyText(path, uid, { uidValidity, maxBytes }));

export const remoteBodyReadOf = (maxBytes: number | null): RemoteBodyRead =>
  maxBytes === null ? fullSourceRead : boundedTextRead(maxBytes);
