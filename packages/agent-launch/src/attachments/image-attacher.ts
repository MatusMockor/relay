import type { SourceAttachment, SourceKind, SourceMessage } from '../contract';
import type { SourceFileFetcher, T3Attachment, T3Client } from '../ports';

const MAX_IMAGES = 8;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_NAME_LENGTH = 255;
const IMAGE_TYPES = new Set(['image/gif', 'image/jpeg', 'image/png', 'image/webp']);

export type MissingReason =
  | 'linked-machine'
  | 'not-an-image'
  | 'too-large'
  | 'too-many'
  | 'transfer-failed';

export interface MissingAttachment {
  name: string;
  reason: MissingReason;
}

export interface AttachedImages {
  attachments: T3Attachment[];
  missing: MissingAttachment[];
}

export interface AttachOptions {
  canUpload: boolean;
}

interface Candidate {
  source: SourceAttachment;
  mimeType: string;
}

const mimeTypeOf = (attachment: SourceAttachment): string =>
  (attachment.mimeType.split(';')[0] ?? '').trim().toLowerCase();

const refusalOf = ({ source, mimeType }: Candidate): MissingReason | null => {
  if (!IMAGE_TYPES.has(mimeType)) {
    return 'not-an-image';
  }
  if (source.sizeBytes > MAX_IMAGE_BYTES) {
    return 'too-large';
  }
  return null;
};

const uploadName = (name: string): string => name.trim().slice(-MAX_NAME_LENGTH) || 'image';

export class ImageAttacher {
  constructor(
    private readonly client: T3Client,
    private readonly files: SourceFileFetcher,
  ) {}

  async attach(
    kind: SourceKind,
    messages: readonly SourceMessage[],
    options: AttachOptions,
  ): Promise<AttachedImages> {
    const candidates = messages
      .flatMap((message) => message.attachments)
      .map((source): Candidate => ({ source, mimeType: mimeTypeOf(source) }));
    const images = candidates.filter((candidate) => refusalOf(candidate) === null);
    const chosen = options.canUpload ? images.slice(0, MAX_IMAGES) : [];
    const skippedReason: MissingReason = options.canUpload ? 'too-many' : 'linked-machine';
    const transfers = await Promise.all(chosen.map((image) => this.transfer(kind, image)));
    return {
      attachments: transfers.filter((attachment) => attachment !== null),
      missing: [
        ...chosen
          .filter((_image, index) => transfers[index] === null)
          .map(({ source }) => ({ name: source.name, reason: 'transfer-failed' as const })),
        ...images
          .slice(chosen.length)
          .map(({ source }) => ({ name: source.name, reason: skippedReason })),
        ...candidates.flatMap((candidate) => {
          const reason = refusalOf(candidate);
          return reason === null ? [] : [{ name: candidate.source.name, reason }];
        }),
      ],
    };
  }

  private async transfer(kind: SourceKind, image: Candidate): Promise<T3Attachment | null> {
    try {
      const bytes = await this.files.fetch(kind, image.source, MAX_IMAGE_BYTES);
      const input = {
        type: 'image',
        name: uploadName(image.source.name),
        mimeType: image.mimeType,
        sizeBytes: bytes.length,
      } as const;
      const upload = await this.client.prepareUpload(input);
      await this.client.putUpload(upload, bytes);
      return { ...input, id: upload.attachmentId };
    } catch {
      return null;
    }
  }
}
