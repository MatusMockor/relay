import { z } from 'zod';
import { GrantedModeSchema } from '../access/granted-mode';
import type {
  T3Capabilities,
  T3EnvironmentLinks,
  T3LaunchResult,
  T3PreparedUpload,
  T3ProjectPage,
  T3Thread,
} from '../ports';

const RUN_STATUSES = [
  'preparing',
  'queued',
  'starting',
  'running',
  'waiting',
  'completed',
  'interrupted',
  'failed',
  'cancelled',
  'rolled_back',
] as const;

const KnownModesSchema = z
  .array(z.string())
  .transform((modes) => modes.flatMap((mode) => GrantedModeSchema.safeParse(mode).data ?? []));

export const EnvironmentLinksSchema: z.ZodType<T3EnvironmentLinks> = z.object({
  environmentId: z.string().min(1),
  links: z.array(
    z.object({
      environmentId: z.string().min(1),
      label: z.string(),
      status: z.enum(['reachable', 'unreachable', 'expired']),
      access: z.string(),
      expiresAt: z.string().nullable(),
      lastError: z.string().nullable(),
    }),
  ),
});

export const ProjectPageSchema: z.ZodType<T3ProjectPage> = z.object({
  projects: z.array(
    z.object({
      id: z.string().min(1),
      title: z.string(),
      workspaceRoot: z.string().nullable().optional(),
      trackedFolders: z
        .array(z.object({ path: z.string().min(1), name: z.string() }))
        .nullable()
        .optional(),
      repositoryIdentity: z.object({ canonicalKey: z.string() }).nullable().optional(),
      updatedAt: z.string().nullable().optional(),
      deletedAt: z.string().nullable().optional(),
      archivedAt: z.string().nullable().optional(),
    }),
  ),
  nextCursor: z.int().nullable(),
});

export const CreatedProjectSchema: z.ZodType<{ id: string }> = z.object({ id: z.string().min(1) });

export const CapabilitiesSchema: z.ZodType<T3Capabilities> = z.object({
  runtimeMode: GrantedModeSchema,
  interactionMode: z.enum(['default', 'plan']),
  providers: z.array(
    z.object({
      providerInstanceId: z.string().min(1),
      driverKind: z.string(),
      displayName: z.string().nullable(),
      models: z.array(
        z.object({
          id: z.string().min(1),
          label: z.string().optional(),
          favorite: z.boolean().optional(),
        }),
      ),
      omittedModels: z.number().optional(),
      runtimeModes: KnownModesSchema.optional(),
      canRunChildTask: z.boolean(),
      constraints: z.array(z.string()),
    }),
  ),
});

export const LaunchResultSchema: z.ZodType<T3LaunchResult> = z.object({
  threadId: z.string().min(1),
  projectId: z.string(),
  link: z.string().optional(),
  runId: z.string().nullable(),
  status: z.enum(RUN_STATUSES).nullable().catch(null),
});

export const ThreadListSchema: z.ZodType<{ threads: T3Thread[] }> = z.object({
  threads: z.array(
    z.object({
      threadId: z.string().min(1),
      projectId: z.string(),
      title: z.string(),
      link: z.string().optional(),
      status: z.enum(['idle', ...RUN_STATUSES]).catch('idle'),
    }),
  ),
});

export const PreparedUploadSchema: z.ZodType<T3PreparedUpload> = z.object({
  attachmentId: z.string().min(1),
  relativeUrl: z.string().startsWith('/'),
  uploadUrl: z.url().optional(),
  expiresAt: z.number().transform((milliseconds) => new Date(milliseconds).toISOString()),
});
