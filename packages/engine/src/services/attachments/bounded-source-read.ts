import { AttachmentTooLargeError, MessageSourceTooLargeError } from '../../errors';
import type { AttachmentReadLimit } from '../../model/attachment-read-limit';
import type { RawMessage } from '../../model/remote-mail';
import type { MailProvider } from '../../ports/mail-provider';
import {
  type RemoteCopyLocation,
  readVerified,
  readVerifiedMessage,
} from '../shared/verified-message-read';
import { requireSourceWithin } from './attachment-size-check';

type SourceRead =
  | { readonly kind: 'source'; readonly raw: RawMessage }
  | { readonly kind: 'too_large' };

const TOO_LARGE: SourceRead = { kind: 'too_large' };

const boundedRead = (
  provider: MailProvider,
  location: RemoteCopyLocation,
  maxSourceBytes: number,
): Promise<SourceRead | null> =>
  provider.fetchMessage(location.path, location.uid, { maxSourceBytes }).then(
    (raw): SourceRead | null => (raw === null ? null : { kind: 'source', raw }),
    (error: unknown) => {
      if (error instanceof MessageSourceTooLargeError) {
        return TOO_LARGE;
      }
      throw error;
    },
  );

export const readSourceWithin = async (
  provider: MailProvider,
  location: RemoteCopyLocation,
  limit: AttachmentReadLimit | undefined,
): Promise<RawMessage | null> => {
  if (limit === undefined) {
    return readVerifiedMessage(provider, location);
  }
  const read = await readVerified(provider, location, () =>
    boundedRead(provider, location, limit.maxSourceBytes),
  );
  if (read?.kind === 'too_large') {
    throw new AttachmentTooLargeError(limit.maxContentBytes, 'source');
  }
  if (read === null) {
    return null;
  }
  requireSourceWithin(read.raw.source, limit);
  return read.raw;
};
