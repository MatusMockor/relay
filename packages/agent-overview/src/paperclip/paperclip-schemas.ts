import { z } from 'zod';
import { excerptOf } from '../core/text';
import { TimestampSchema } from '../core/timestamp';

const OptionalTextSchema = z.string().nullish().catch(null);
export const ExecutionSchema = z
  .object({ phase: z.string().nullish(), recoveryOwner: z.string().nullish() })
  .nullish();
export type PaperclipExecution = z.infer<typeof ExecutionSchema>;

export const BlockerAttentionSchema = z
  .object({
    state: z.string(),
    blockingTreeLive: z.boolean().nullish(),
    unresolvedBlockerCount: z.number().nullish().catch(null),
  })
  .nullish()
  .catch(null);
export type PaperclipBlockerAttention = z.infer<typeof BlockerAttentionSchema>;

const OptionalMomentSchema = TimestampSchema.nullish().catch(null);

export const PaperclipCompaniesSchema = z.array(
  z.object({
    id: z.uuid(),
    name: z.string(),
    status: z.string(),
    issuePrefix: z.string().nullish(),
  }),
);
export type PaperclipCompany = z.infer<typeof PaperclipCompaniesSchema>[number];

export const PaperclipAgentsSchema = z.array(z.object({ id: z.string(), name: z.string() }));

export const PaperclipLiveRunSchema = z.object({
  id: z.string().min(1),
  agentId: z.string(),
  agentName: z.string().nullish(),
  status: z.string(),
  issueId: z.string().nullish(),
  createdAt: TimestampSchema,
  startedAt: TimestampSchema.nullish(),
  lastOutputAt: TimestampSchema.nullish(),
  lastEventAt: TimestampSchema.nullish(),
  execution: ExecutionSchema,
  continuationAttempt: z.number().int().nullish().catch(null),
  outputSilence: z
    .object({ level: z.string(), silenceStartedAt: TimestampSchema.nullish() })
    .nullish()
    .catch(null),
});
export type PaperclipLiveRun = z.infer<typeof PaperclipLiveRunSchema>;
export const PaperclipLiveRunsSchema = z.array(PaperclipLiveRunSchema);

export const LIVE_STATUSES: ReadonlySet<string> = new Set(['queued', 'running']);

export const PaperclipFinishedRunSchema = z
  .object({
    id: z.string().min(1),
    agentId: z.string(),
    status: z.string(),
    contextSnapshot: z.object({ issueId: z.string().nullish() }).nullish().catch(null),
    createdAt: TimestampSchema,
    startedAt: TimestampSchema.nullish(),
    finishedAt: TimestampSchema.nullish(),
    errorCode: OptionalTextSchema,
    error: OptionalTextSchema,
  })
  .transform(({ contextSnapshot, error, ...run }) => ({
    ...run,
    error: excerptOf(error),
    issueId: contextSnapshot?.issueId ?? null,
  }));
export type PaperclipFinishedRun = z.infer<typeof PaperclipFinishedRunSchema>;
export const PaperclipFinishedRunsSchema = z.array(PaperclipFinishedRunSchema);

const PaperclipIssueSchema = z.object({
  id: z.string(),
  title: z.string(),
  identifier: z.string().nullish(),
  status: z.string().nullish(),
  updatedAt: z.string().nullish(),
  blockerAttention: BlockerAttentionSchema,
});
export type PaperclipIssue = z.infer<typeof PaperclipIssueSchema>;
export const PaperclipIssuesSchema = z.array(PaperclipIssueSchema);

export const PaperclipClosedPageSchema = z
  .object({
    results: z.array(z.object({ issue: PaperclipIssueSchema.nullish() })),
    hasMore: z.boolean(),
  })
  .transform(({ results, hasMore }) => ({
    issues: results.flatMap(({ issue }) => (issue ? [issue] : [])),
    hasMore,
  }));
export type PaperclipClosedPage = z.infer<typeof PaperclipClosedPageSchema>;

const CardMetadataSchema = z
  .object({
    issueId: z.string().nullish(),
    assigneeAgentId: OptionalTextSchema,
    assigneeUserId: OptionalTextSchema,
  })
  .nullish()
  .catch(null);

const CardDetailSchema = z
  .object({
    kind: z.string(),
    summaryExcerpt: OptionalTextSchema,
    promptExcerpt: OptionalTextSchema,
    planTitle: OptionalTextSchema,
    firstQuestionText: OptionalTextSchema,
    agentName: OptionalTextSchema,
    failureReasonExcerpt: OptionalTextSchema,
  })
  .nullish()
  .catch(null);

export const PaperclipCardSchema = z.object({
  id: z.string().min(1),
  sourceKind: z.string(),
  whyNow: z.string().nullish(),
  subject: z.object({
    kind: z.string().nullish(),
    id: z.string().nullish(),
    title: z.string().nullish(),
    identifier: OptionalTextSchema,
    status: OptionalTextSchema,
    href: z.string().nullish(),
    metadata: CardMetadataSchema,
  }),
  relatedIssue: z
    .object({
      id: z.string().nullish(),
      title: z.string().nullish(),
      identifier: OptionalTextSchema,
      status: OptionalTextSchema,
      metadata: CardMetadataSchema,
    })
    .nullish(),
  severity: OptionalTextSchema,
  expiresAt: OptionalMomentSchema,
  decideBy: OptionalTextSchema,
  originAgentName: OptionalTextSchema,
  detail: CardDetailSchema,
  obligationKey: z.string().nullish(),
  obligationLeadId: z.string().nullish(),
  activityAt: TimestampSchema,
});
export type PaperclipCard = z.infer<typeof PaperclipCardSchema>;

export const PaperclipAttentionSchema = z.object({
  items: z.array(PaperclipCardSchema),
  nextCursor: z.string().nullable(),
});
