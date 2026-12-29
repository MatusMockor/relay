import type { SourceAttachment, SourceKind, SourceMessage } from '../contract';
import type {
  AttachedImages,
  AttachOptions,
  ImageAttachments,
  MissingAttachment,
  MissingReason,
  SourceFileFetcher,
  T3Attachment,
  T3Client,
} from '../ports';
import { contradicts, imageFormatOf, isImageType, isUnspecificType } from './image-format';

const MAX_IMAGES = 8;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_NAME_LENGTH = 255;

type Transfer = { attachment: T3Attachment } | { reason: MissingReason };

const refusalOf = (source: SourceAttachment): MissingReason | null => {
  if (!isImageType(source.mimeType) && !isUnspecificType(source.mimeType)) {
    return 'not-an-image';
  }
  if (source.sizeBytes > MAX_IMAGE_BYTES) {
    return 'too-large';
  }
  return null;
};

const chooseImages = (candidates: readonly SourceAttachment[]): ReadonlySet<SourceAttachment> => {
  const declared = candidates.filter(({ mimeType }) => isImageType(mimeType));
  const undeclared = candidates.filter(({ mimeType }) => !isImageType(mimeType));
  return new Set([...declared, ...undeclared].slice(0, MAX_IMAGES));
};

const uploadName = (name: string): string => name.trim().slice(-MAX_NAME_LENGTH) || 'image';

export class ImageAttacher implements ImageAttachments {
  constructor(
    private readonly client: T3Client,
    private readonly files: SourceFileFetcher,
  ) {}

  async attach(
    kind: SourceKind,
    messages: readonly SourceMessage[],
    options: AttachOptions,
  ): Promise<AttachedImages> {
    const sources = messages.flatMap((message) => message.attachments);
    const candidates = sources.filter((source) => refusalOf(source) === null);
    const chosen = options.canUpload ? chooseImages(candidates) : new Set<SourceAttachment>();
    const skippedReason: MissingReason = options.canUpload ? 'too-many' : 'linked-machine';
    const transfers = await Promise.all(
      candidates
        .filter((source) => chosen.has(source))
        .map(async (source) => ({ source, result: await this.transfer(kind, source) })),
    );
    return {
      attachments: transfers.flatMap(({ result }) =>
        'attachment' in result ? [result.attachment] : [],
      ),
      missing: [
        ...transfers.flatMap(({ source, result }): MissingAttachment[] =>
          'reason' in result ? [{ name: source.name, reason: result.reason }] : [],
        ),
        ...candidates
          .filter((source) => !chosen.has(source))
          .map(({ name }) => ({ name, reason: skippedReason })),
        ...sources.flatMap((source): MissingAttachment[] => {
          const reason = refusalOf(source);
          return reason === null ? [] : [{ name: source.name, reason }];
        }),
      ],
    };
  }

  private async transfer(kind: SourceKind, source: SourceAttachment): Promise<Transfer> {
    try {
      const { bytes, contentType } = await this.files.fetch(kind, source, MAX_IMAGE_BYTES);
      const mimeType = imageFormatOf(bytes);
      if (mimeType === null || contradicts(contentType, mimeType)) {
        return { reason: 'not-an-image' };
      }
      const input = {
        type: 'image',
        name: uploadName(source.name),
        mimeType,
        sizeBytes: bytes.length,
      } as const;
      const upload = await this.client.prepareUpload(input);
      await this.client.putUpload(upload, bytes);
      return { attachment: { ...input, id: upload.attachmentId } };
    } catch {
      return { reason: 'transfer-failed' };
    }
  }
}
