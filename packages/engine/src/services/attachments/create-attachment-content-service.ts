import type { EngineDeps } from '../../engine-deps';
import type { MailProviderSessions } from '../shared/mail-provider-sessions';
import { PlacementLocations } from '../shared/placement-locations';
import { AttachmentContentService } from './attachment-content-service';
import { DEFAULT_ATTACHMENT_READ_OPTIONS } from './attachment-read-options';
import { ReceivedAttachmentReader } from './received-attachment-reader';
import { sourceFallbackLimitOf } from './source-fallback-limit';

export const createAttachmentContentService = (
  deps: EngineDeps,
  sessions: MailProviderSessions,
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
          parser: deps.messageParser,
          sourceFallback: sourceFallbackLimitOf(reads.sourceFallbackMaxBytes),
        });
  return new AttachmentContentService(deps.attachmentStore, received);
};
