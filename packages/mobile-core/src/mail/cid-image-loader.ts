import {
  CID_IMAGE_TYPES,
  type CidCaps,
  type CidImage,
  MOBILE_CID_CAPS,
} from '@relay/client/mail-html';
import {
  type AttachmentContent,
  type AttachmentReadLimit,
  attachmentReadLimit,
  AttachmentTooLargeError,
  type Logger,
  NotFoundError,
} from '@relay/engine';
import type { AttachmentId, UserId } from '@relay/shared/domain';
import type { InlinePart } from '../protocol/mobile-request';

export interface AttachmentContents {
  content(
    userId: UserId,
    attachmentId: AttachmentId,
    limit?: AttachmentReadLimit,
  ): Promise<AttachmentContent>;
}

export interface CidImageLoaderDeps {
  readonly attachments: AttachmentContents;
  readonly encodeBase64: (bytes: Uint8Array) => string;
  readonly logger: Logger;
  readonly caps?: CidCaps;
}

export interface CidImageSource {
  load(userId: UserId, parts: readonly InlinePart[]): Promise<ReadonlyMap<string, CidImage>>;
}

const UNREADABLE: unique symbol = Symbol('unreadable');
const SKIPPED: unique symbol = Symbol('skipped');

type Read = Uint8Array | typeof SKIPPED | typeof UNREADABLE;

const isSkippable = (error: unknown): boolean =>
  error instanceof AttachmentTooLargeError || error instanceof NotFoundError;

const typeOf = (part: InlinePart): string => part.contentType.trim().toLowerCase();

export class CidImageLoader implements CidImageSource {
  private readonly caps: CidCaps;

  constructor(private readonly deps: CidImageLoaderDeps) {
    this.caps = deps.caps ?? MOBILE_CID_CAPS;
  }

  async load(userId: UserId, parts: readonly InlinePart[]): Promise<ReadonlyMap<string, CidImage>> {
    const images = new Map<string, CidImage>();
    const maxSourceBytes = attachmentReadLimit(this.caps.maxBytesTotal).maxSourceBytes;
    let used = 0;
    for (const part of parts.filter((candidate) => CID_IMAGE_TYPES.has(typeOf(candidate)))) {
      const remaining = this.caps.maxBytesTotal - used;
      if (images.size >= this.caps.maxImages || remaining <= 0) {
        return images;
      }
      const maxContentBytes = Math.min(this.caps.maxBytesEach, remaining);
      const read = await this.read(userId, part, { maxContentBytes, maxSourceBytes });
      if (read === UNREADABLE) {
        return images;
      }
      if (read === SKIPPED) {
        continue;
      }
      used += read.byteLength;
      images.set(part.contentId, {
        contentType: typeOf(part),
        base64: this.deps.encodeBase64(read),
      });
    }
    return images;
  }

  private async read(userId: UserId, part: InlinePart, limit: AttachmentReadLimit): Promise<Read> {
    try {
      const found = await this.deps.attachments.content(userId, part.attachmentId, limit);
      return found.content;
    } catch (error) {
      if (isSkippable(error)) {
        return SKIPPED;
      }
      this.deps.logger.warn('An inline mail image could not be read', { error });
      return UNREADABLE;
    }
  }
}
