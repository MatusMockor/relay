import { z } from 'zod';
import {
  LauncherCatalogSchema,
  LauncherConnectionSchema,
  LauncherDraftIdSchema,
  LauncherDraftSchema,
  LauncherLaunchInputSchema,
  LauncherLaunchResultSchema,
  LauncherOptionsSchema,
  LauncherSignInInputSchema,
  LauncherSignInResultSchema,
  LauncherSignOutResultSchema,
  LauncherSourceSchema,
} from '../domain/launcher';
import { invokeChannel } from './define';

export const launcherInvokeChannels = {
  'local.launcher.connection': invokeChannel(z.undefined(), LauncherConnectionSchema),
  'local.launcher.signIn': invokeChannel(LauncherSignInInputSchema, LauncherSignInResultSchema),
  'local.launcher.signOut': invokeChannel(z.undefined(), LauncherSignOutResultSchema),
  'local.launcher.open': invokeChannel(LauncherSourceSchema, LauncherDraftSchema),
  'local.launcher.options': invokeChannel(
    z.object({ draftId: LauncherDraftIdSchema }),
    LauncherOptionsSchema,
  ),
  'local.launcher.catalog': invokeChannel(
    z.object({ environmentId: z.string().min(1).max(512) }),
    LauncherCatalogSchema,
  ),
  'local.launcher.launch': invokeChannel(LauncherLaunchInputSchema, LauncherLaunchResultSchema),
};
