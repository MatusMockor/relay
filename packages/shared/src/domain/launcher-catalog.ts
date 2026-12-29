import { z } from 'zod';

export const LaunchTargetIdSchema = z.string().min(1).max(512);

export const LaunchActionSchema = z.enum(['check', 'propose', 'fix']);
export type LaunchAction = z.infer<typeof LaunchActionSchema>;

export const LaunchMachineCertaintySchema = z.enum(['verified', 'stale', 'incomplete']);
export type LaunchMachineCertainty = z.infer<typeof LaunchMachineCertaintySchema>;

export const LaunchMachineOptionSchema = z.object({
  environmentId: z.string(),
  label: z.string(),
  status: z.enum(['online', 'offline', 'expired']),
  isLocal: z.boolean(),
});
export type LaunchMachineOption = z.infer<typeof LaunchMachineOptionSchema>;

export const LaunchFolderOptionSchema = z.object({ path: z.string(), name: z.string() });
export type LaunchFolderOption = z.infer<typeof LaunchFolderOptionSchema>;

export const LaunchProjectOptionSchema = z.object({
  environmentId: z.string(),
  projectId: z.string(),
  title: z.string(),
  repositoryKey: z.string().nullable(),
  workspaceRoot: z.string().nullable(),
  folders: z.array(LaunchFolderOptionSchema),
  isScratch: z.boolean(),
  updatedAt: z.string().nullable(),
});
export type LaunchProjectOption = z.infer<typeof LaunchProjectOptionSchema>;

export const LaunchAgentOptionSchema = z.object({
  instanceId: z.string(),
  driverKind: z.string(),
  provider: z.string(),
  vendor: z.string().nullable(),
  model: z.string(),
  modelName: z.string(),
  label: z.string(),
});
export type LaunchAgentOption = z.infer<typeof LaunchAgentOptionSchema>;

export const LauncherModelReferenceSchema = z.object({
  instanceId: LaunchTargetIdSchema,
  driverKind: LaunchTargetIdSchema.nullable(),
  model: LaunchTargetIdSchema,
});
export type LauncherModelReference = z.infer<typeof LauncherModelReferenceSchema>;
