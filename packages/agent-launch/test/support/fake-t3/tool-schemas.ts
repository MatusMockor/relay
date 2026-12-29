import { z } from 'zod';

const EnvironmentTarget = z.string().min(1).optional();
const Page = { cursor: z.int().min(0).optional(), limit: z.int().min(1).max(100).optional() };

const AttachmentSchema = z.strictObject({
  type: z.enum(['image', 'file']),
  id: z.string().min(1),
  name: z.string().min(1).max(255),
  mimeType: z.string().min(1),
  sizeBytes: z.int().min(1),
});

export const ProjectListInput = z.strictObject({ environmentId: EnvironmentTarget, ...Page });

export const ProjectCreateInput = z.strictObject({
  environmentId: EnvironmentTarget,
  title: z.string().trim().min(1),
  workspaceRoot: z.string().trim().min(1),
});

export const CapabilitiesInput = z.strictObject({
  environmentId: EnvironmentTarget,
  search: z.string().min(1).max(200).optional(),
  refresh: z.boolean().optional(),
});

export const EnvironmentLinksInput = z.strictObject({});

export const ThreadLaunchInput = z.strictObject({
  title: z.string().min(1),
  projectId: z.string().min(1).optional(),
  scratch: z.boolean().optional(),
  message: z.string().max(120_000).optional(),
  attachments: z.array(AttachmentSchema).max(8).optional(),
  modelSelection: z.object({ instanceId: z.string(), model: z.string() }).optional(),
  runtimeMode: z.enum(['approval-required', 'auto-accept-edits', 'auto', 'full-access']).optional(),
  interactionMode: z.enum(['default', 'plan']).optional(),
  workspaceStrategy: z
    .discriminatedUnion('type', [
      z.object({ type: z.literal('root'), branch: z.string().optional() }),
      z.object({
        type: z.literal('worktree'),
        baseRef: z.string().optional(),
        branch: z.string().optional(),
        startFromOrigin: z.boolean().optional(),
        repositories: z
          .array(z.object({ path: z.string().min(1) }))
          .max(128)
          .optional(),
      }),
    ])
    .optional(),
  clientRequestId: z.string().min(1).max(256).optional(),
  environmentId: EnvironmentTarget,
});

export const ThreadListInput = z.strictObject({
  environmentId: EnvironmentTarget,
  projectId: z.string().min(1).optional(),
  allProjects: z.boolean().optional(),
  clientRequestId: z.string().min(1).max(256).optional(),
  archived: z.boolean().optional(),
  ...Page,
});

export const PrepareUploadInput = z.strictObject({
  upload: z.discriminatedUnion('type', [
    z.strictObject({
      type: z.literal('image'),
      name: z.string().min(1).max(255),
      mimeType: z.enum(['image/gif', 'image/jpeg', 'image/png', 'image/webp']),
      sizeBytes: z
        .int()
        .min(1)
        .max(10 * 1024 * 1024),
    }),
    z.strictObject({
      type: z.literal('file'),
      name: z.string().min(1).max(255),
      mimeType: z.string().min(1).max(100),
      sizeBytes: z
        .int()
        .min(1)
        .max(50 * 1024 * 1024),
    }),
  ]),
});
