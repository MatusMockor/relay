import { z } from 'zod';
import { LauncherFailureSchema } from './launcher';
import { LaunchProjectOptionSchema, LaunchTargetIdSchema } from './launcher-catalog';

export const LauncherProjectsInputSchema = z.object({ environmentId: LaunchTargetIdSchema });
export type LauncherProjectsInput = z.infer<typeof LauncherProjectsInputSchema>;

export const LauncherProjectsSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('ready'), projects: z.array(LaunchProjectOptionSchema) }),
  LauncherFailureSchema.extend({ status: z.literal('failed') }),
]);
export type LauncherProjects = z.infer<typeof LauncherProjectsSchema>;

export const LauncherNewProjectSchema = z.object({
  environmentId: LaunchTargetIdSchema,
  workspaceRoot: z.string().max(4096),
});
export type LauncherNewProject = z.infer<typeof LauncherNewProjectSchema>;

export const LauncherAddProjectFailureSchema = z.enum([
  'sign-in-required',
  'access-denied',
  'machine-offline',
  'machine-expired',
  'invalid-path',
  'folder-missing',
  'project-hidden',
  'refused',
  'uncertain',
  'unavailable',
]);
export type LauncherAddProjectFailure = z.infer<typeof LauncherAddProjectFailureSchema>;

export const LauncherAddedProjectSchema = z.discriminatedUnion('status', [
  z.object({
    status: z.enum(['added', 'existing']),
    project: LaunchProjectOptionSchema,
    projects: z.array(LaunchProjectOptionSchema),
  }),
  z.object({ status: z.literal('failed'), reason: LauncherAddProjectFailureSchema }),
]);
export type LauncherAddedProject = z.infer<typeof LauncherAddedProjectSchema>;
