import { MailClientError } from '@relay/client';
import { attachmentFolderOf, type CoreConnection } from '@relay/mobile-core';
import { type ApiErrorBody, MAX_ATTACHMENT_BYTES } from '@relay/shared';
import type { AttachmentOpener, OpenableAttachment } from '../features/thread/attachment-opening';
import { formatByteSize } from '../features/thread/byte-size';
import { fileUriOf } from './file-uri';
import { oneAtATime } from './one-at-a-time';

export const ATTACHMENT_OPEN_LIMIT_BYTES = 25_000_000;
export const SMALLEST_DECODED_SHARE = 0.7;

const DOWNLOAD_FAILED = 'Prílohu sa nepodarilo stiahnuť.';
const MISSING_ON_SERVER = 'Príloha už na serveri nie je. Správa bola asi zmazaná.';
const OPEN_FAILED = 'Prílohu sa nepodarilo otvoriť.';

export type ShareFile = (uri: string, contentType: string) => Promise<void>;

export interface AttachmentOpenerDeps {
  readonly request: CoreConnection['request'];
  readonly share: ShareFile;
  readonly root: string;
  readonly nonce: () => string;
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
  const openNow = oneAtATime(async (attachment: OpenableAttachment) => {
    const folder = deps.nonce();
    const result = await deps.request({
      kind: 'attachment.file',
      attachmentId: attachment.id,
      maxBytes,
      folder,
    });
    if (!result.ok) {
      throw downloadFailure(result.error, maxBytes);
    }
    const { relativePath, contentType } = result.data;
    if (attachmentFolderOf(relativePath) !== folder) {
      throw openFailure();
    }
    try {
      await deps.share(fileUriOf(deps.root, relativePath), contentType);
    } catch {
      throw openFailure();
    }
  });
  return {
    open: async (attachment) => {
      if (attachment.size * SMALLEST_DECODED_SHARE > maxBytes) {
        throw tooLarge(maxBytes);
      }
      await openNow(attachment);
    },
  };
};
