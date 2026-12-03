import type { AttachmentReferenceRepository, EngineDeps } from '@relay/engine';

export interface LocalStore
  extends Required<
    Pick<
      EngineDeps,
      | 'repositories'
      | 'unitOfWork'
      | 'messageAttachmentLookup'
      | 'messageBodyRepairs'
      | 'historyBackfills'
      | 'messageUids'
      | 'messageBodies'
    >
  > {
  readonly attachmentReferences: AttachmentReferenceRepository;
  close(): void;
}
