import { MailClientError } from '@relay/client';
import {
  ATTACHMENT_OPEN_LIMIT_BYTES,
  type AttachmentLimitScope,
  attachmentFolderOf,
  type CoreConnection,
} from '@relay/mobile-core';
import { type ApiErrorBody, mayFitWhenDecoded } from '@relay/shared';
import type { AttachmentOpener, OpenableAttachment } from '../features/thread/attachment-opening';
import { formatByteSize } from '../features/thread/byte-size';
import { fileUriOf } from './file-uri';
import { oneAtATime } from './one-at-a-time';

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

const TOO_LARGE_SUBJECTS: Readonly<Record<AttachmentLimitScope, string>> = {
  content: 'Príloha je príliš veľká na otvorenie v telefóne',
  source: 'Správa s touto prílohou je príliš veľká na stiahnutie do telefónu',
};

const tooLarge = (limitBytes: number, scope: AttachmentLimitScope): MailClientError =>
  new MailClientError({
    code: 'validation_failed',
    message: `${TOO_LARGE_SUBJECTS[scope]} (viac ako ${formatByteSize(limitBytes)}).`,
  });

const downloadFailure = (error: ApiErrorBody): MailClientError => {
  if (error.code === 'not_found') {
    return new MailClientError({ code: 'not_found', message: MISSING_ON_SERVER });
  }
  return new MailClientError({ code: error.code, message: DOWNLOAD_FAILED });
};

const openFailure = (): MailClientError =>
  new MailClientError({ code: 'internal', message: OPEN_FAILED });

export const createAttachmentOpener = (deps: AttachmentOpenerDeps): AttachmentOpener => {
  const maxBytes = Math.min(
    deps.maxBytes ?? ATTACHMENT_OPEN_LIMIT_BYTES,
    ATTACHMENT_OPEN_LIMIT_BYTES,
  );
  const openNow = oneAtATime(async (attachment: OpenableAttachment) => {
    const folder = deps.nonce();
    const result = await deps.request({
      kind: 'attachment.file',
      attachmentId: attachment.id,
      maxBytes,
      folder,
    });
    if (!result.ok) {
      throw downloadFailure(result.error);
    }
    if (result.data.status === 'too_large') {
      throw tooLarge(result.data.limitBytes, result.data.scope);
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
      if (!mayFitWhenDecoded(attachment.size, maxBytes)) {
        throw tooLarge(maxBytes, 'content');
      }
      await openNow(attachment);
    },
  };
};
