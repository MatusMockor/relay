import { MailClientError } from '@relay/client';
import { type ApiErrorBody, MAX_ATTACHMENT_BYTES, type RelayBridge } from '@relay/shared';
import type { AttachmentOpener, OpenableAttachment } from '../features/thread/attachment-opening';
import { formatByteSize } from '../features/thread/byte-size';
import type { AttachmentCache } from './attachment-cache';
import { safeFilename } from './safe-filename';

export const ATTACHMENT_OPEN_LIMIT_BYTES = 25_000_000;

const DOWNLOAD_FAILED = 'Prílohu sa nepodarilo stiahnuť.';
const MISSING_ON_SERVER = 'Príloha už na serveri nie je. Správa bola asi zmazaná.';
const OPEN_FAILED = 'Prílohu sa nepodarilo otvoriť.';

export type ShareFile = (uri: string, contentType: string) => Promise<void>;

export interface AttachmentOpenerDeps {
  readonly bridge: Pick<RelayBridge, 'invoke'>;
  readonly cache: AttachmentCache;
  readonly share: ShareFile;
  readonly maxBytes?: number;
}

const tooLarge = (maxBytes: number): MailClientError =>
  new MailClientError({
    code: 'validation_failed',
    message: `Príloha je príliš veľká na otvorenie v telefóne (viac ako ${formatByteSize(maxBytes)}).`,
  });

const downloadFailure = (error: ApiErrorBody, maxBytes: number): MailClientError => {
  if (error.code === 'validation_failed') {
    return tooLarge(maxBytes);
  }
  if (error.code === 'not_found') {
    return new MailClientError({ code: 'not_found', message: MISSING_ON_SERVER });
  }
  return new MailClientError({ code: error.code, message: DOWNLOAD_FAILED });
};

const openFailure = (): MailClientError =>
  new MailClientError({ code: 'internal', message: OPEN_FAILED });

export const createAttachmentOpener = (deps: AttachmentOpenerDeps): AttachmentOpener => {
  const maxBytes = Math.min(deps.maxBytes ?? ATTACHMENT_OPEN_LIMIT_BYTES, MAX_ATTACHMENT_BYTES);
  const saveAndShare = async (
    attachment: OpenableAttachment,
    name: string,
    contentBase64: string,
  ): Promise<void> => {
    try {
      const uri = await deps.cache.write(attachment.id, name, contentBase64);
      await deps.share(uri, attachment.contentType);
    } catch {
      deps.cache.remove(attachment.id);
      throw openFailure();
    }
  };
  return {
    open: async (attachment) => {
      if (attachment.size > maxBytes) {
        throw tooLarge(maxBytes);
      }
      const result = await deps.bridge.invoke('local.attachments.content', {
        attachmentId: attachment.id,
        maxBytes,
      });
      if (!result.ok) {
        throw downloadFailure(result.error, maxBytes);
      }
      const name = safeFilename(
        attachment.filename ?? result.data.filename,
        attachment.contentType,
      );
      await saveAndShare(attachment, name, result.data.contentBase64);
    },
  };
};
