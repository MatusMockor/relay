import {
  CID_IMAGE_TYPES,
  type CidCaps,
  type CidImage,
  cidMediaType,
  MOBILE_CID_CAPS,
} from '@relay/client/mail-page';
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
import { type CidCandidate, cidCandidates } from './cid-candidates';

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

export interface LoadedCidImages {
  readonly images: ReadonlyMap<string, CidImage>;
  readonly incomplete: boolean;
}

export interface CidImageSource {
  load(
    userId: UserId,
    parts: readonly InlinePart[],
    referenced: ReadonlySet<string>,
  ): Promise<LoadedCidImages>;
}

type Read =
  | { readonly kind: 'image'; readonly contentType: string; readonly content: Uint8Array }
  | { readonly kind: 'skip' }
  | { readonly kind: 'unreachable' };

const SKIP: Read = { kind: 'skip' };
const UNREACHABLE: Read = { kind: 'unreachable' };

const isRefusal = (error: unknown): boolean =>
  error instanceof AttachmentTooLargeError || error instanceof NotFoundError;

const imageOf = (found: AttachmentContent): Read => {
  const contentType = cidMediaType(found.contentType);
  if (!CID_IMAGE_TYPES.has(contentType)) {
    return SKIP;
  }
  return { kind: 'image', contentType, content: found.content };
};

export class CidImageLoader implements CidImageSource {
  private readonly caps: CidCaps;
  private readonly maxSourceBytes: number;

  constructor(private readonly deps: CidImageLoaderDeps) {
    this.caps = deps.caps ?? MOBILE_CID_CAPS;
    this.maxSourceBytes = attachmentReadLimit(this.caps.maxBytesTotal).maxSourceBytes;
  }

  async load(
    userId: UserId,
    parts: readonly InlinePart[],
    referenced: ReadonlySet<string>,
  ): Promise<LoadedCidImages> {
    const images = new Map<string, CidImage>();
    const candidates = cidCandidates(parts, referenced).slice(0, this.caps.maxImages);
    let used = 0;
    for (const candidate of candidates) {
      const remaining = this.caps.maxBytesTotal - used;
      if (remaining <= 0) {
        return { images, incomplete: false };
      }
      const read = await this.read(userId, candidate, Math.min(this.caps.maxBytesEach, remaining));
      if (read.kind === 'unreachable') {
        return { images, incomplete: true };
      }
      if (read.kind === 'image') {
        used += read.content.byteLength;
        images.set(candidate.part.contentId, {
          contentType: read.contentType,
          base64: this.deps.encodeBase64(read.content),
        });
      }
    }
    return { images, incomplete: false };
  }

  private async read(
    userId: UserId,
    { part }: CidCandidate,
    maxContentBytes: number,
  ): Promise<Read> {
    try {
      const found = await this.deps.attachments.content(userId, part.attachmentId, {
        maxContentBytes,
        maxSourceBytes: this.maxSourceBytes,
      });
      return imageOf(found);
    } catch (error) {
      if (isRefusal(error)) {
        return SKIP;
      }
      this.deps.logger.warn('An inline mail image could not be read', { error });
      return UNREACHABLE;
    }
  }
}
