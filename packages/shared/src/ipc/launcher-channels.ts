import { z } from 'zod';
import {
  LauncherCatalogSchema,
  LauncherConnectionSchema,
  LauncherDraftIdSchema,
  LauncherDraftSchema,
  LauncherEarlierSchema,
  LauncherLaunchInputSchema,
  LauncherLaunchResultSchema,
  LauncherMachinesSchema,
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
  'local.launcher.refreshMachines': invokeChannel(z.undefined(), LauncherMachinesSchema),
  'local.launcher.catalog': invokeChannel(
    z.object({ environmentId: z.string().min(1).max(512) }),
    LauncherCatalogSchema,
  ),
  'local.launcher.reconcile': invokeChannel(
    z.object({ draftId: LauncherDraftIdSchema }),
    LauncherEarlierSchema,
  ),
  'local.launcher.launch': invokeChannel(LauncherLaunchInputSchema, LauncherLaunchResultSchema),
};
