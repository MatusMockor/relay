import { z } from 'zod';
import { TimestampSchema } from '../../core/timestamp';
import { BlockerAttentionSchema, ExecutionSchema } from '../paperclip-schemas';

const IdSchema = z.string().min(1);
const OptionalIdSchema = IdSchema.nullish();

const PrincipalSchema = z.object({
  type: z.string(),
  agentId: OptionalIdSchema,
  userId: OptionalIdSchema,
});
export type PaperclipPrincipal = z.infer<typeof PrincipalSchema>;

const DocumentSummarySchema = z.object({
  key: z.string(),
  latestRevisionId: OptionalIdSchema,
});

const RecoveryActionSchema = z.object({
  ownerType: z.string().nullish(),
  cause: z.string().nullish().catch(null),
  evidence: z.object({ latestRunId: z.string().nullish() }).nullish().catch(null),
});

export const PaperclipTaskIssueSchema = z.object({
  id: z.uuid(),
  companyId: z.uuid(),
  identifier: z.string().nullish(),
  title: z.string(),
  description: z.string().nullish(),
  status: z.string(),
  priority: z.string().nullish(),
  assigneeAgentId: OptionalIdSchema,
  assigneeUserId: OptionalIdSchema,
  createdByAgentId: OptionalIdSchema,
  createdByUserId: OptionalIdSchema,
  conversationAgentId: OptionalIdSchema,
  createdAt: TimestampSchema,
  startedAt: TimestampSchema.nullish(),
  updatedAt: TimestampSchema,
  blockerAttention: BlockerAttentionSchema,
  executionBlocker: z.object({ canContinue: z.boolean().nullish() }).nullish(),
  activeRecoveryAction: RecoveryActionSchema.nullish(),
  unblockDescriptor: z.unknown(),
  reviewAttention: z.object({ state: z.string() }).nullish(),
  executionPolicy: z
    .object({ stages: z.array(z.object({ id: OptionalIdSchema, type: z.string() })).nullish() })
    .nullish(),
  executionState: z
    .object({
      status: z.string().nullish(),
      currentStageId: OptionalIdSchema,
      currentParticipant: PrincipalSchema.nullish(),
      returnAssignee: PrincipalSchema.nullish(),
    })
    .nullish(),
  documentSummaries: z.array(DocumentSummarySchema).nullish(),
  workProducts: z.array(z.object({ id: z.string() })).nullish(),
});
export type PaperclipTaskIssue = z.infer<typeof PaperclipTaskIssueSchema>;

export const PaperclipCommentSchema = z.object({
  id: IdSchema,
  body: z.string(),
  authorType: z.string().nullish(),
  authorAgentId: OptionalIdSchema,
  derivedAuthorAgentId: OptionalIdSchema,
  authorUserId: OptionalIdSchema,
  clientRequestId: OptionalIdSchema,
  createdAt: TimestampSchema,
  updatedAt: TimestampSchema.nullish(),
  deletedAt: TimestampSchema.nullish(),
});
export type PaperclipComment = z.infer<typeof PaperclipCommentSchema>;
export const PaperclipCommentsSchema = z.array(PaperclipCommentSchema);

export const PaperclipDocumentSchema = z.object({
  id: IdSchema,
  key: IdSchema,
  title: z.string().nullish(),
  body: z.string(),
  latestRevisionId: OptionalIdSchema,
  createdByAgentId: OptionalIdSchema,
  updatedByAgentId: OptionalIdSchema,
  updatedAt: TimestampSchema,
});
export type PaperclipDocument = z.infer<typeof PaperclipDocumentSchema>;
export const PaperclipDocumentsSchema = z.array(PaperclipDocumentSchema);

export const PaperclipAttachmentSchema = z.object({
  id: IdSchema,
  issueCommentId: OptionalIdSchema,
  originalFilename: z.string().nullish(),
  contentType: z.string().nullish(),
  byteSize: z.number().int().nonnegative().nullish(),
  sha256: z.string().nullish(),
  createdByUserId: OptionalIdSchema,
  createdAt: TimestampSchema.nullish(),
});
export type PaperclipAttachment = z.infer<typeof PaperclipAttachmentSchema>;
export const PaperclipAttachmentsSchema = z.array(PaperclipAttachmentSchema);

export const PaperclipInteractionSchema = z.object({
  id: IdSchema,
  kind: z.string(),
  status: z.string(),
  title: z.string().nullish(),
  payload: z.unknown(),
  result: z.unknown(),
  acceptanceBlocker: z.string().nullish(),
});
export type PaperclipInteraction = z.infer<typeof PaperclipInteractionSchema>;
export const PaperclipInteractionsSchema = z.array(PaperclipInteractionSchema);

export const PaperclipApprovalSchema = z.object({
  id: IdSchema,
  type: z.string(),
  status: z.string(),
  payload: z.unknown(),
  decisionNote: z.string().nullish(),
  updatedAt: TimestampSchema,
});
export type PaperclipApproval = z.infer<typeof PaperclipApprovalSchema>;
export const PaperclipApprovalsSchema = z.array(PaperclipApprovalSchema);

export const PaperclipDecisionsSchema = z.array(
  z.object({ id: IdSchema, title: z.string(), originIssueId: OptionalIdSchema }),
);
export type PaperclipDecision = z.infer<typeof PaperclipDecisionsSchema>[number];

export const PaperclipTreeStateSchema = z.object({
  activePauseHold: z.object({ holdId: IdSchema }).nullable(),
});

export const PaperclipTaskLiveRunsSchema = z.array(
  z.object({
    id: IdSchema,
    agentId: IdSchema,
    status: z.string(),
    createdAt: TimestampSchema,
    startedAt: TimestampSchema.nullish(),
    execution: ExecutionSchema,
  }),
);
export type PaperclipTaskLiveRun = z.infer<typeof PaperclipTaskLiveRunsSchema>[number];

export const PaperclipTaskRunsSchema = z.array(
  z.object({
    runId: IdSchema,
    contextIssueId: OptionalIdSchema,
    agentId: IdSchema,
    status: z.string(),
    createdAt: TimestampSchema,
    startedAt: TimestampSchema.nullish(),
    finishedAt: TimestampSchema.nullish(),
    errorCode: z.string().nullish(),
    retryOfRunId: OptionalIdSchema,
  }),
);
export type PaperclipTaskRun = z.infer<typeof PaperclipTaskRunsSchema>[number];

export const PaperclipTaskAgentsSchema = z.array(
  z.object({
    id: IdSchema,
    name: z.string(),
    status: z.string(),
    role: z.string().nullish(),
    title: z.string().nullish(),
  }),
);
export type PaperclipTaskAgent = z.infer<typeof PaperclipTaskAgentsSchema>[number];

export const PaperclipSessionSchema = z.object({ session: z.object({ userId: IdSchema }) });

export const PaperclipStoredIssueSchema = z.object({
  id: z.uuid(),
  companyId: z.uuid(),
  identifier: z.string().nullish(),
  status: z.string(),
});
export type PaperclipStoredIssue = z.infer<typeof PaperclipStoredIssueSchema>;

export const PaperclipStoredFileSchema = z.object({ id: IdSchema });
export const PaperclipResolutionSchema = z.object({ status: z.string() });
export const PaperclipWakeReceiptSchema = z.object({
  status: z.string(),
  retryOfRunId: OptionalIdSchema,
  reason: z.string().nullish(),
});
export type PaperclipWakeReceipt = z.infer<typeof PaperclipWakeReceiptSchema>;

const FoundSchema = z.object({
  score: z.number().catch(0),
  updatedAt: TimestampSchema.nullish(),
  issue: z
    .object({
      id: z.uuid(),
      identifier: z.string().nullish(),
      title: z.string(),
      status: z.string(),
    })
    .nullish(),
  artifact: z
    .object({
      issueId: z.uuid(),
      issueIdentifier: z.string().nullish(),
      issueTitle: z.string(),
    })
    .nullish(),
});
export type PaperclipFound = z.infer<typeof FoundSchema>;
export const PaperclipSearchSchema = z.object({
  results: z.array(FoundSchema),
  hasMore: z.boolean(),
});

export const PaperclipErrorSchema = z.object({
  error: z.string(),
  code: z.string().nullish(),
});
