import { createHash } from 'node:crypto';
import type { AgentWorkUpload } from '@relay/shared/domain';
import { AgentSourceError } from '../../core/agent-source-error';
import { LostAnswerError } from './lost-answer-error';
import { isMe } from './paperclip-task';
import type { PaperclipWorkReads } from './paperclip-work-reads';
import { refused } from './paperclip-work-refusal';
import type { PaperclipAttachment } from './paperclip-work-schemas';
import type { PaperclipWorkWrites } from './paperclip-work-writes';

export interface UploadJob {
  readonly companyId: string;
  readonly issueId: string;
  readonly isContinued: boolean;
  readonly files: readonly AgentWorkUpload[];
  readonly consequence?: string;
  readonly assertWanted: () => Promise<void>;
  readonly onStored?: (file: AgentWorkUpload) => void;
}

export interface UploadDeps {
  readonly reads: PaperclipWorkReads;
  readonly writes: PaperclipWorkWrites;
}

type IsReusable = (stored: PaperclipAttachment) => boolean;

interface PreparedFile {
  readonly file: AgentWorkUpload;
  readonly sha256: string;
}

export const assertNoEmptyFile = (files: readonly AgentWorkUpload[]): void => {
  const empty = files.find(({ bytes }) => bytes.byteLength === 0);
  if (empty !== undefined) {
    throw refused(`Súbor ${empty.name} je prázdny, Paperclip ho neprijme. Nič sa neodoslalo.`);
  }
};

export const fileNames = (files: readonly AgentWorkUpload[]): string =>
  files.map(({ name }) => name).join(', ');

const storedName = (name: string): string => name.split(/[\\/]/).at(-1) ?? name;

const contentKey = (name: string, sha256: string): string => JSON.stringify([name, sha256]);

const prepared = (files: readonly AgentWorkUpload[]): PreparedFile[] => {
  const byContent = new Map(
    files.map((file) => {
      const sha256 = createHash('sha256').update(file.bytes).digest('hex');
      return [contentKey(storedName(file.name), sha256), { file, sha256 }];
    }),
  );
  return [...byContent.values()];
};

const matching = (
  attachments: readonly PaperclipAttachment[],
  { file, sha256 }: PreparedFile,
  isReusable: IsReusable,
): string | null =>
  attachments.find(
    (stored) =>
      isReusable(stored) &&
      stored.sha256 === sha256 &&
      stored.byteSize === file.bytes.byteLength &&
      stored.originalFilename === storedName(file.name),
  )?.id ?? null;

export class UploadedFiles {
  private readonly foreign = new Map<string, ReadonlySet<string>>();

  async store(deps: UploadDeps, job: UploadJob): Promise<readonly string[]> {
    if (job.files.length === 0) {
      return [];
    }
    const [present, myUserId] = await Promise.all([
      deps.reads.attachments(job.issueId),
      deps.reads.myUserId(),
    ]);
    const foreign = this.foreignOn(job, present);
    const isReusable: IsReusable = ({ id, issueCommentId, createdByUserId }) =>
      !foreign.has(id) && !issueCommentId && isMe({ myUserId }, createdByUserId ?? '');
    const ids: string[] = [];
    for (const file of prepared(job.files)) {
      ids.push(
        matching(present, file, isReusable) ?? (await this.upload(deps, job, file, isReusable)),
      );
      job.onStored?.(file.file);
    }
    return ids;
  }

  forget(issueId: string): void {
    this.foreign.delete(issueId);
  }

  private foreignOn(
    { issueId, isContinued }: UploadJob,
    present: readonly PaperclipAttachment[],
  ): ReadonlySet<string> {
    const known = this.foreign.get(issueId);
    if (known !== undefined) {
      return known;
    }
    const foreign = new Set(isContinued ? [] : present.map(({ id }) => id));
    this.foreign.set(issueId, foreign);
    return foreign;
  }

  private async upload(
    { reads, writes }: UploadDeps,
    { companyId, issueId, consequence = '', assertWanted }: UploadJob,
    file: PreparedFile,
    isReusable: IsReusable,
  ): Promise<string> {
    await assertWanted();
    try {
      return await writes.upload(companyId, issueId, file.file);
    } catch (error) {
      if (!(error instanceof AgentSourceError)) {
        throw error;
      }
      const landed =
        error instanceof LostAnswerError
          ? matching(await reads.attachments(issueId).catch(() => []), file, isReusable)
          : null;
      if (landed !== null) {
        return landed;
      }
      throw refused(
        `Súbor ${file.file.name} sa nepodarilo nahrať. ${error.message} ${consequence}`.trim(),
        error,
      );
    }
  }
}
