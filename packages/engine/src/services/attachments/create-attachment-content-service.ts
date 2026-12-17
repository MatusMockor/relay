import type { EngineDeps } from '../../engine-deps';
import type { LingeringSessions } from '../shared/lingering-sessions';
import { PlacementLocations } from '../shared/placement-locations';
import { AttachmentContentService } from './attachment-content-service';
import { DEFAULT_ATTACHMENT_READ_OPTIONS } from './attachment-read-options';
import { ReceivedAttachmentCache } from './received-attachment-cache';
import { ReceivedAttachmentReader } from './received-attachment-reader';
import { RemotePartsCache } from './remote-parts-cache';
import { sourceFallbackLimitOf } from './source-fallback-limit';

const PARTS_CACHE_ENTRIES = 64;

export const createAttachmentContentService = (
  deps: EngineDeps,
  sessions: Pick<LingeringSessions, 'with'>,
): AttachmentContentService => {
  const lookup = deps.messageAttachmentLookup;
  const extractor = deps.attachmentExtractor;
  const reads = { ...DEFAULT_ATTACHMENT_READ_OPTIONS, ...deps.options.attachmentReads };
  const received =
    lookup === undefined || extractor === undefined
      ? null
      : new ReceivedAttachmentReader({
          lookup,
          extractor,
          accounts: deps.repositories.accounts,
          locations: new PlacementLocations(deps.repositories.mailboxes),
          syncStates: deps.repositories.syncStates,
          sessions,
          sourceFallback: sourceFallbackLimitOf(reads.sourceFallbackMaxBytes),
          cache: new ReceivedAttachmentCache(deps.clock, {
            maxBytes: reads.cacheBytes,
            maxEntries: reads.cacheEntries,
            ttlMs: reads.cacheTtlMs,
          }),
          partsCache: new RemotePartsCache(
            reads.cacheBytes > 0 && reads.cacheEntries > 0 ? PARTS_CACHE_ENTRIES : 0,
          ),
        });
  return new AttachmentContentService(deps.attachmentStore, received);
};
