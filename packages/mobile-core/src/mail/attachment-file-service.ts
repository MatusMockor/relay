import {
  type AttachmentChunkSink,
  type AttachmentReadLimit,
  AttachmentTooLargeError,
  attachmentReadLimit,
  EngineError,
  type Logger,
  NotFoundError,
  type StreamedAttachment,
} from '@relay/engine';
import type { ApiErrorBody } from '@relay/shared/api';
import type { AttachmentId, UserId } from '@relay/shared/domain';
import type { IpcResult } from '@relay/shared/ipc';
import type { AttachmentCache } from '../files/attachment-cache';
import { safeFilename } from '../files/safe-filename';
import type {
  AttachmentFileRequest,
  AttachmentFileResult,
  AttachmentSweepResult,
  WrittenAttachmentFile,
} from '../protocol/mobile-request';

export const ATTACHMENT_OPEN_MAX_AGE_MS = 10 * 60_000;
const TEMPORARY_NAME = '.attachment.part';

const NOT_IMPLEMENTED: ApiErrorBody = {
  code: 'not_implemented',
  message: 'Toto zariadenie nevie ukladať prílohy.',
};
const WRITE_FAILED: ApiErrorBody = { code: 'internal', message: 'Prílohu sa nepodarilo uložiť.' };

export interface AttachmentStreams {
  stream(
    userId: UserId,
    attachmentId: AttachmentId,
    limit: AttachmentReadLimit,
    sink: AttachmentChunkSink,
  ): Promise<StreamedAttachment>;
}

export interface AttachmentFileServiceDeps {
  readonly attachments: AttachmentStreams;
  readonly cache: AttachmentCache | null;
  readonly now: () => number;
  readonly logger: Logger;
}

const failure = (error: ApiErrorBody): IpcResult<never> => ({ ok: false, error });

export class AttachmentFileService {
  constructor(private readonly deps: AttachmentFileServiceDeps) {}

  async write(
    userId: UserId,
    request: AttachmentFileRequest,
  ): Promise<IpcResult<AttachmentFileResult>> {
    const { cache } = this.deps;
    if (cache === null) {
      return failure(NOT_IMPLEMENTED);
    }
    cache.sweep(ATTACHMENT_OPEN_MAX_AGE_MS, this.deps.now());
    const folder = cache.newFolder(request.folder);
    const temporary = cache.published(folder, TEMPORARY_NAME);
    if (!cache.files.create(temporary)) {
      this.deps.logger.warn('The attachment file could not be created', { folder });
      return failure(WRITE_FAILED);
    }
    try {
      return { ok: true, data: await this.publish(cache, userId, request, temporary) };
    } catch (error) {
      cache.files.remove(temporary);
      return this.refusalOf(error);
    }
  }

  sweep(): Promise<IpcResult<AttachmentSweepResult>> {
    const { cache } = this.deps;
    if (cache === null) {
      return Promise.resolve(failure(NOT_IMPLEMENTED));
    }
    const removed = cache.sweep(ATTACHMENT_OPEN_MAX_AGE_MS, this.deps.now());
    return Promise.resolve({ ok: true, data: { removed } });
  }

  private async publish(
    cache: AttachmentCache,
    userId: UserId,
    request: AttachmentFileRequest,
    temporary: string,
  ): Promise<WrittenAttachmentFile> {
    const sink: AttachmentChunkSink = (chunk) =>
      cache.files.append(temporary, chunk)
        ? Promise.resolve()
        : Promise.reject(new EngineError('internal', 'An attachment chunk was not written'));
    const limit = attachmentReadLimit(request.maxBytes);
    const streamed = await this.deps.attachments.stream(userId, request.attachmentId, limit, sink);
    const filename = safeFilename(streamed.filename, streamed.contentType);
    const relativePath = cache.published(request.folder, filename);
    if (!cache.files.move(temporary, relativePath)) {
      throw new EngineError('internal', 'The attachment file was not published');
    }
    return {
      status: 'written',
      relativePath,
      filename,
      contentType: streamed.contentType,
      size: streamed.bytes,
    };
  }

  private refusalOf(error: unknown): IpcResult<AttachmentFileResult> {
    if (error instanceof AttachmentTooLargeError) {
      return {
        ok: true,
        data: { status: 'too_large', limitBytes: error.limitBytes, scope: error.scope },
      };
    }
    if (error instanceof NotFoundError) {
      return failure({ code: 'not_found', message: error.message });
    }
    this.deps.logger.warn('An attachment could not be written to a file', { error });
    return failure(WRITE_FAILED);
  }
}
