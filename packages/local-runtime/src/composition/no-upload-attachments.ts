import { type AttachmentBlobCatalog, type AttachmentStore, ValidationError } from '@relay/engine';
import type { LocalAttachments } from './local-core-input';

const UPLOADS_UNAVAILABLE = 'Prílohy sa v telefóne zatiaľ neposielajú';

const refusingStore: AttachmentStore = {
  put: () => Promise.reject(new ValidationError(UPLOADS_UNAVAILABLE)),
  get: () => Promise.resolve(null),
  delete: () => Promise.resolve(false),
};

const emptyCatalog: AttachmentBlobCatalog = {
  listCreatedBefore: () => Promise.resolve([]),
  deleteUnreferenced: () => Promise.resolve([]),
};

export const noUploadAttachments = (): LocalAttachments => ({
  store: refusingStore,
  blobs: emptyCatalog,
});
