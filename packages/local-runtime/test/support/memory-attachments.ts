import type {
  AttachmentBlobCatalog,
  AttachmentBlobQuery,
  AttachmentReferenceRepository,
  AttachmentStore,
  AttachmentUpload,
  Clock,
  IdGenerator,
  StoredAttachment,
  StoredAttachmentBlob,
} from '@relay/engine';
import type { AttachmentId, DraftAttachment, UserId } from '@relay/shared/domain';

interface MemoryAttachmentEntry {
  readonly userId: UserId;
  readonly stored: StoredAttachment;
  readonly createdAt: string;
}

export class MemoryAttachmentStore implements AttachmentStore {
  readonly entries = new Map<AttachmentId, MemoryAttachmentEntry>();

  constructor(
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  put(userId: UserId, upload: AttachmentUpload): Promise<DraftAttachment> {
    const attachment: DraftAttachment = {
      id: this.ids.generate('attachment'),
      filename: upload.filename,
      contentType: upload.contentType,
      size: upload.content.byteLength,
    };
    this.entries.set(attachment.id, {
      userId,
      stored: { attachment, content: upload.content },
      createdAt: this.clock.now().toISOString(),
    });
    return Promise.resolve(attachment);
  }

  get(userId: UserId, attachmentId: AttachmentId): Promise<StoredAttachment | null> {
    const entry = this.entries.get(attachmentId);
    return Promise.resolve(entry?.userId === userId ? entry.stored : null);
  }

  delete(userId: UserId, attachmentId: AttachmentId): Promise<boolean> {
    if (this.entries.get(attachmentId)?.userId !== userId) {
      return Promise.resolve(false);
    }
    return Promise.resolve(this.entries.delete(attachmentId));
  }
}

export class MemoryAttachmentBlobCatalog implements AttachmentBlobCatalog {
  constructor(
    private readonly store: MemoryAttachmentStore,
    private readonly references: AttachmentReferenceRepository,
  ) {}

  listCreatedBefore(query: AttachmentBlobQuery): Promise<StoredAttachmentBlob[]> {
    const blobs = [...this.store.entries.entries()]
      .map(([id, entry]) => ({ id, createdAt: entry.createdAt }))
      .filter((blob) => Date.parse(blob.createdAt) < Date.parse(query.createdBefore))
      .filter((blob) => query.after === null || blob.id > query.after)
      .sort((left, right) => (left.id < right.id ? -1 : 1));
    return Promise.resolve(blobs.slice(0, query.limit));
  }

  async deleteUnreferenced(ids: readonly AttachmentId[]): Promise<AttachmentId[]> {
    const referenced = new Set(await this.references.findReferenced(ids));
    return ids.filter((id) => !referenced.has(id) && this.store.entries.delete(id));
  }
}

export const memoryAttachments =
  (ids: IdGenerator, clock: Clock) => (references: AttachmentReferenceRepository) => {
    const store = new MemoryAttachmentStore(ids, clock);
    return { store, blobs: new MemoryAttachmentBlobCatalog(store, references) };
  };
