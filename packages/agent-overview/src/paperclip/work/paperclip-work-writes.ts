import type { AgentWorkUpload } from '@relay/shared/domain';
import { z } from 'zod';
import { jsonBody, type PaperclipBody, type PaperclipWorkHttp } from './paperclip-work-http';
import {
  PaperclipResolutionSchema,
  PaperclipStoredFileSchema,
  type PaperclipStoredIssue,
  PaperclipStoredIssueSchema,
  type PaperclipWakeReceipt,
  PaperclipWakeReceiptSchema,
} from './paperclip-work-schemas';

export interface IssueChange {
  readonly status?: 'todo' | 'in_progress' | 'done';
  readonly assigneeAgentId?: string;
  readonly assigneeUserId?: null;
}

export interface OwnerComment {
  readonly text: string;
  readonly requestKey: string;
  readonly attachmentIds: readonly string[];
}

export interface NewIssue {
  readonly companyId: string;
  readonly agentId: string;
  readonly text: string;
  readonly status: 'todo' | 'backlog';
  readonly requestKey: string;
}

export type InteractionAnswer =
  | { readonly action: 'accept' }
  | { readonly action: 'reject'; readonly reason?: string }
  | {
      readonly action: 'respond';
      readonly questionId: string;
      readonly optionIds: readonly string[];
      readonly otherText?: string;
    };

const attached = (ids: readonly string[]) => (ids.length === 0 ? {} : { attachmentIds: ids });

const multipart = async ({ name, mimeType, bytes }: AgentWorkUpload): Promise<PaperclipBody> => {
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(bytes)], { type: mimeType }), name);
  const encoded = new Response(form);
  return {
    type: encoded.headers.get('content-type') ?? 'multipart/form-data',
    content: new Uint8Array(await encoded.arrayBuffer()),
  };
};

const answerBody = (answer: InteractionAnswer): unknown => {
  if (answer.action === 'accept') {
    return {};
  }
  if (answer.action === 'reject') {
    return answer.reason === undefined ? {} : { reason: answer.reason };
  }
  const { questionId, optionIds, otherText } = answer;
  return {
    answers: [{ questionId, optionIds, ...(otherText === undefined ? {} : { otherText }) }],
  };
};

export class PaperclipWorkWrites {
  constructor(
    private readonly http: PaperclipWorkHttp,
    private readonly signal: AbortSignal,
  ) {}

  change(
    issueId: string,
    change: IssueChange,
    comment?: OwnerComment,
  ): Promise<PaperclipStoredIssue> {
    const spoken =
      comment === undefined
        ? {}
        : {
            comment: comment.text,
            commentClientRequestId: comment.requestKey,
            ...attached(comment.attachmentIds),
          };
    return this.http.write(
      { method: 'PATCH', path: `/api/issues/${issueId}`, body: jsonBody({ ...change, ...spoken }) },
      PaperclipStoredIssueSchema,
      this.signal,
    );
  }

  async say(issueId: string, { text, requestKey, attachmentIds }: OwnerComment): Promise<void> {
    await this.post(
      `/api/issues/${issueId}/comments`,
      { body: text, clientRequestId: requestKey, ...attached(attachmentIds) },
      PaperclipStoredFileSchema,
    );
  }

  async approveStalled(issueId: string, note: string | null): Promise<void> {
    await this.post(
      `/api/issues/${issueId}/stalled-review-decision`,
      { action: 'approve', ...(note === null ? {} : { note }) },
      z.unknown(),
    );
  }

  answer(issueId: string, interactionId: string, answer: InteractionAnswer) {
    return this.post(
      `/api/issues/${issueId}/interactions/${interactionId}/${answer.action}`,
      answerBody(answer),
      PaperclipResolutionSchema,
    );
  }

  resolveApproval(approvalId: string, verdict: 'approve' | 'reject', decisionNote?: string) {
    return this.post(
      `/api/approvals/${approvalId}/${verdict}`,
      decisionNote === undefined ? {} : { decisionNote },
      PaperclipResolutionSchema,
    );
  }

  create({ companyId, agentId, text, status, requestKey }: NewIssue) {
    return this.post(
      `/api/companies/${companyId}/issues`,
      {
        description: text,
        status,
        priority: 'medium',
        workMode: 'standard',
        assigneeAgentId: agentId,
        allowDuplicate: true,
        idempotencyKey: requestKey,
      },
      PaperclipStoredIssueSchema,
    );
  }

  async upload(companyId: string, issueId: string, file: AgentWorkUpload): Promise<string> {
    const { id } = await this.http.write(
      {
        method: 'POST',
        path: `/api/companies/${companyId}/issues/${issueId}/attachments`,
        body: await multipart(file),
      },
      PaperclipStoredFileSchema,
      this.signal,
    );
    return id;
  }

  async cancelRun(runId: string): Promise<void> {
    await this.post(`/api/heartbeat-runs/${runId}/cancel`, {}, z.unknown());
  }

  async resume(agentId: string): Promise<void> {
    await this.post(`/api/agents/${agentId}/resume`, {}, z.unknown());
  }

  retryRun(agentId: string, failedRunId: string): Promise<PaperclipWakeReceipt> {
    return this.post(
      `/api/agents/${agentId}/wakeup`,
      {
        source: 'on_demand',
        triggerDetail: 'manual',
        reason: 'retry_failed_run',
        failedRunId,
      },
      PaperclipWakeReceiptSchema,
    );
  }

  private post<Schema extends z.ZodType>(
    path: string,
    value: unknown,
    schema: Schema,
  ): Promise<z.output<Schema>> {
    return this.http.write({ method: 'POST', path, body: jsonBody(value) }, schema, this.signal);
  }
}
