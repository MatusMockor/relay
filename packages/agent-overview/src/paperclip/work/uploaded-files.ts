import { createHash } from 'node:crypto';
import type { AgentWorkUpload } from '@relay/shared/domain';
import { AgentSourceError } from '../../core/agent-source-error';
import { refused } from './paperclip-work-refusal';
import type { PaperclipWorkWrites } from './paperclip-work-writes';

export interface UploadJob {
  readonly requestKey: string;
  readonly companyId: string;
  readonly issueId: string;
  readonly files: readonly AgentWorkUpload[];
  readonly consequence: string;
}

export const fileNames = (files: readonly AgentWorkUpload[]): string =>
  files.map(({ name }) => name).join(', ');

const fingerprintOf = ({ name, mimeType, bytes }: AgentWorkUpload): string =>
  createHash('sha256')
    .update(JSON.stringify([name, mimeType]))
    .update(bytes)
    .digest('hex');

export class UploadedFiles {
  private readonly stored = new Map<string, ReadonlyMap<string, string>>();

  async store(writes: PaperclipWorkWrites, job: UploadJob): Promise<readonly string[]> {
    const ids = new Set<string>();
    for (const file of job.files) {
      ids.add(await this.storeOnce(writes, job, file));
    }
    return [...ids];
  }

  forget(requestKey: string): void {
    this.stored.delete(requestKey);
  }

  private async storeOnce(
    writes: PaperclipWorkWrites,
    job: UploadJob,
    file: AgentWorkUpload,
  ): Promise<string> {
    const fingerprint = fingerprintOf(file);
    const earlier = this.stored.get(job.requestKey);
    const known = earlier?.get(fingerprint);
    if (known !== undefined) {
      return known;
    }
    const id = await this.upload(writes, job, file);
    this.stored.set(job.requestKey, new Map([...(earlier ?? []), [fingerprint, id]]));
    return id;
  }

  private async upload(
    writes: PaperclipWorkWrites,
    { companyId, issueId, consequence }: UploadJob,
    file: AgentWorkUpload,
  ): Promise<string> {
    try {
      return await writes.upload(companyId, issueId, file);
    } catch (error) {
      if (!(error instanceof AgentSourceError)) {
        throw error;
      }
      throw refused(
        `Súbor ${file.name} sa nepodarilo nahrať. ${error.message} ${consequence}`,
        error,
      );
    }
  }
}
