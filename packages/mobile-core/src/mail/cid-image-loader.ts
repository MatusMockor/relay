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

export interface CidImageSource {
  load(
    userId: UserId,
    parts: readonly InlinePart[],
    referenced: ReadonlySet<string>,
  ): Promise<ReadonlyMap<string, CidImage>>;
}

type Read =
  | { readonly kind: 'image'; readonly contentType: string; readonly content: Uint8Array }
  | { readonly kind: 'skip' }
  | { readonly kind: 'stop' };

const SKIP: Read = { kind: 'skip' };
const STOP: Read = { kind: 'stop' };

const refusalOf = (error: unknown): Read | null => {
  if (error instanceof AttachmentTooLargeError) {
    return error.scope === 'source' ? STOP : SKIP;
  }
  return error instanceof NotFoundError ? SKIP : null;
};

const imageOf = (found: AttachmentContent): Read => {
  const contentType = cidMediaType(found.contentType);
  if (!CID_IMAGE_TYPES.has(contentType)) {
    return SKIP;
  }
  return { kind: 'image', contentType, content: found.content };
};

export class CidImageLoader implements CidImageSource {
  private readonly caps: CidCaps;

  constructor(private readonly deps: CidImageLoaderDeps) {
    this.caps = deps.caps ?? MOBILE_CID_CAPS;
  }

  async load(
    userId: UserId,
    parts: readonly InlinePart[],
    referenced: ReadonlySet<string>,
  ): Promise<ReadonlyMap<string, CidImage>> {
    const images = new Map<string, CidImage>();
    const candidates = cidCandidates(parts, referenced).slice(0, this.caps.maxImages);
    let used = 0;
    for (const candidate of candidates) {
      const remaining = this.caps.maxBytesTotal - used;
      if (remaining <= 0) {
        return images;
      }
      const read = await this.read(userId, candidate, Math.min(this.caps.maxBytesEach, remaining));
      if (read.kind === 'stop') {
        return images;
      }
      if (read.kind === 'image') {
        used += read.content.byteLength;
        images.set(candidate.part.contentId, {
          contentType: read.contentType,
          base64: this.deps.encodeBase64(read.content),
        });
      }
    }
    return images;
  }

  private async read(
    userId: UserId,
    { part }: CidCandidate,
    maxContentBytes: number,
  ): Promise<Read> {
    const { maxSourceBytes } = attachmentReadLimit(this.caps.maxBytesTotal);
    try {
      const found = await this.deps.attachments.content(userId, part.attachmentId, {
        maxContentBytes,
        maxSourceBytes,
      });
      return imageOf(found);
    } catch (error) {
      const refusal = refusalOf(error);
      if (refusal !== null) {
        return refusal;
      }
      this.deps.logger.warn('An inline mail image could not be read', { error });
      return STOP;
    }
  }
}
