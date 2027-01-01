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

export class UploadedFiles {
  private readonly stored = new Map<string, readonly string[]>();

  async store(writes: PaperclipWorkWrites, job: UploadJob): Promise<readonly string[]> {
    for (const file of job.files.slice(this.idsOf(job.requestKey).length)) {
      const id = await this.upload(writes, job, file);
      this.stored.set(job.requestKey, [...this.idsOf(job.requestKey), id]);
    }
    return this.idsOf(job.requestKey);
  }

  forget(requestKey: string): void {
    this.stored.delete(requestKey);
  }

  private idsOf(requestKey: string): readonly string[] {
    return this.stored.get(requestKey) ?? [];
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
