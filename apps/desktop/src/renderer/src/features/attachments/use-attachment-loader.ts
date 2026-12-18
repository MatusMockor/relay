import type { MailClient } from '@relay/client';
import { useClient } from '@relay/client/react';
import type { BlobLoader } from './use-blob-action';
import { AttachmentBlobCache } from './viewer/attachment-blob-cache';

const caches = new WeakMap<MailClient, AttachmentBlobCache>();

const cacheFor = (client: MailClient): AttachmentBlobCache => {
  const existing = caches.get(client);
  if (existing !== undefined) {
    return existing;
  }
  const created = new AttachmentBlobCache((attachment) =>
    client.downloadAttachment(attachment.id).then((file) => file.blob),
  );
  caches.set(client, created);
  return created;
};

export const useAttachmentCache = (): AttachmentBlobCache => cacheFor(useClient());

export const useAttachmentLoader = (): BlobLoader => useAttachmentCache().load;
