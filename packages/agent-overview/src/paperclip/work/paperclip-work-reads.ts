import type { AgentWorkUpload } from '@relay/shared/domain';
import type { z } from 'zod';
import { AgentSourceError } from '../../core/agent-source-error';
import { encodeSegment } from '../../core/url-segment';
import { PaperclipCompaniesSchema, type PaperclipCompany } from '../paperclip-schemas';
import type { PaperclipWorkHttp } from './paperclip-work-http';
import {
  PaperclipApprovalsSchema,
  type PaperclipAttachment,
  PaperclipAttachmentsSchema,
  type PaperclipComment,
  PaperclipCommentSchema,
  PaperclipCommentsSchema,
  PaperclipDecisionsSchema,
  PaperclipDocumentSchema,
  PaperclipDocumentsSchema,
  PaperclipInteractionsSchema,
  PaperclipSearchSchema,
  PaperclipSessionSchema,
  PaperclipTaskAgentsSchema,
  PaperclipTaskIssueSchema,
  PaperclipTaskLiveRunsSchema,
  PaperclipTaskRunsSchema,
  PaperclipTreeStateSchema,
} from './paperclip-work-schemas';
import type { ReplyCache } from './reply-cache';
import { DECISION_PAGE } from './task-decisions';

export const COMMENT_PAGE = 100;
const SEARCH_LIMIT = 50;

export class PaperclipWorkReads {
  constructor(
    private readonly http: PaperclipWorkHttp,
    private readonly signal: AbortSignal,
    private readonly cache?: ReplyCache,
  ) {}

  companies(): Promise<PaperclipCompany[]> {
    return this.read('/api/companies', PaperclipCompaniesSchema);
  }

  agents(companyId: string) {
    return this.read(`/api/companies/${companyId}/agents`, PaperclipTaskAgentsSchema);
  }

  search(companyId: string, query: string) {
    const params = new URLSearchParams({ q: query, limit: String(SEARCH_LIMIT) });
    return this.read(
      `/api/companies/${companyId}/search?${params.toString()}`,
      PaperclipSearchSchema,
    );
  }

  openDecisions(companyId: string) {
    const params = new URLSearchParams({ status: 'open', limit: String(DECISION_PAGE) });
    return this.read(
      `/api/companies/${companyId}/decisions?${params.toString()}`,
      PaperclipDecisionsSchema,
    );
  }

  async isTreePaused(issueId: string): Promise<boolean> {
    const path = `/api/issues/${issueId}/tree-control/state`;
    return (await this.read(path, PaperclipTreeStateSchema)).activePauseHold !== null;
  }

  issue(issueId: string) {
    return this.read(`/api/issues/${issueId}`, PaperclipTaskIssueSchema);
  }

  async comments(issueId: string, before?: string): Promise<PaperclipComment[]> {
    return (await this.commentPage(issueId, 'desc', before)).reverse();
  }

  oldestComments(issueId: string, after?: string): Promise<PaperclipComment[]> {
    return this.commentPage(issueId, 'asc', after);
  }

  comment(issueId: string, commentId: string) {
    return this.read(`/api/issues/${issueId}/comments/${commentId}`, PaperclipCommentSchema);
  }

  documents(issueId: string) {
    return this.read(`/api/issues/${issueId}/documents`, PaperclipDocumentsSchema);
  }

  document(issueId: string, key: string) {
    return this.read(
      `/api/issues/${issueId}/documents/${encodeSegment(key)}`,
      PaperclipDocumentSchema,
    );
  }

  attachments(issueId: string) {
    return this.read(`/api/issues/${issueId}/attachments`, PaperclipAttachmentsSchema);
  }

  interactions(issueId: string) {
    return this.read(`/api/issues/${issueId}/interactions`, PaperclipInteractionsSchema);
  }

  approvals(issueId: string) {
    return this.read(`/api/issues/${issueId}/approvals`, PaperclipApprovalsSchema);
  }

  liveRuns(issueId: string) {
    return this.read(`/api/issues/${issueId}/live-runs`, PaperclipTaskLiveRunsSchema);
  }

  runs(issueId: string) {
    return this.read(`/api/issues/${issueId}/runs`, PaperclipTaskRunsSchema);
  }

  async myUserId(): Promise<string | null> {
    try {
      const { session } = await this.read('/api/auth/get-session', PaperclipSessionSchema);
      return session.userId;
    } catch (error) {
      if (error instanceof AgentSourceError) {
        return null;
      }
      throw error;
    }
  }

  async content(file: PaperclipAttachment): Promise<AgentWorkUpload> {
    const bytes = await this.http.download(`/api/attachments/${file.id}/content`, this.signal);
    return {
      name: file.originalFilename || 'priloha',
      mimeType: file.contentType ?? 'application/octet-stream',
      bytes: new Uint8Array(bytes),
    };
  }

  private commentPage(
    issueId: string,
    order: 'asc' | 'desc',
    after?: string,
  ): Promise<PaperclipComment[]> {
    const params = new URLSearchParams({
      order,
      limit: String(COMMENT_PAGE),
      ...(after === undefined ? {} : { after }),
    });
    return this.read(
      `/api/issues/${issueId}/comments?${params.toString()}`,
      PaperclipCommentsSchema,
    );
  }

  private read<Schema extends z.ZodType>(path: string, schema: Schema): Promise<z.output<Schema>> {
    return this.http.read(path, schema, this.signal, this.cache);
  }
}
