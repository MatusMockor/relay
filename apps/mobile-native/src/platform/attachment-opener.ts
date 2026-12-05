import { MailClientError } from '@relay/client';
import {
  type ApiErrorBody,
  type LocalAttachmentContent,
  LocalAttachmentContentSchema,
  MAX_ATTACHMENT_BYTES,
  type RelayBridge,
} from '@relay/shared';
import type { AttachmentOpener, OpenableAttachment } from '../features/thread/attachment-opening';
import { formatByteSize } from '../features/thread/byte-size';
import type { AttachmentCache, CachedAttachment } from './attachment-cache';
import { oneAtATime } from './one-at-a-time';
import { safeFilename } from './safe-filename';

export const ATTACHMENT_OPEN_LIMIT_BYTES = 4_000_000;

const DOWNLOAD_FAILED = 'Prílohu sa nepodarilo stiahnuť.';
const MESSAGE_TOO_LARGE = 'Správa s touto prílohou je príliš veľká na stiahnutie do telefónu.';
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

const downloadFailure = (error: ApiErrorBody): MailClientError => {
  if (error.code === 'validation_failed') {
    return new MailClientError({ code: 'validation_failed', message: MESSAGE_TOO_LARGE });
  }
  if (error.code === 'not_found') {
    return new MailClientError({ code: 'not_found', message: MISSING_ON_SERVER });
  }
  return new MailClientError({ code: error.code, message: DOWNLOAD_FAILED });
};

const openFailure = (): MailClientError =>
  new MailClientError({ code: 'internal', message: OPEN_FAILED });

const paddingOf = (base64: string): number => {
  if (base64.endsWith('==')) {
    return 2;
  }
  return base64.endsWith('=') ? 1 : 0;
};

const decodedLength = (base64: string): number => (base64.length / 4) * 3 - paddingOf(base64);

const contentOf = (data: unknown, maxBytes: number): LocalAttachmentContent => {
  const parsed = LocalAttachmentContentSchema.safeParse(data);
  if (!parsed.success || decodedLength(parsed.data.contentBase64) > maxBytes) {
    throw new MailClientError({ code: 'internal', message: DOWNLOAD_FAILED });
  }
  return parsed.data;
};

export const createAttachmentOpener = (deps: AttachmentOpenerDeps): AttachmentOpener => {
  const maxBytes = Math.min(deps.maxBytes ?? ATTACHMENT_OPEN_LIMIT_BYTES, MAX_ATTACHMENT_BYTES);
  const saved = async (
    attachment: OpenableAttachment,
    name: string,
    contentBase64: string,
  ): Promise<CachedAttachment> => {
    try {
      return await deps.cache.write(attachment.id, name, contentBase64);
    } catch {
      throw openFailure();
    }
  };
  const share = async (cached: CachedAttachment, contentType: string): Promise<void> => {
    try {
      await deps.share(cached.uri, contentType);
    } catch {
      cached.remove();
      throw openFailure();
    }
  };
  const openNow = oneAtATime(async (attachment: OpenableAttachment) => {
    const result = await deps.bridge.invoke('local.attachments.content', {
      attachmentId: attachment.id,
      maxBytes,
    });
    if (!result.ok) {
      throw downloadFailure(result.error);
    }
    const content = contentOf(result.data, maxBytes);
    const name = safeFilename(attachment.filename ?? content.filename, attachment.contentType);
    const cached = await saved(attachment, name, content.contentBase64);
    await share(cached, attachment.contentType);
  });
  return {
    open: async (attachment) => {
      if (attachment.size > maxBytes) {
        throw tooLarge(maxBytes);
      }
      await openNow(attachment);
    },
  };
};
