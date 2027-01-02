import { z } from 'zod';
import { OkResponseSchema } from '../api/common';
import {
  LauncherCatalogInputSchema,
  LauncherCatalogSchema,
  LauncherConnectionSchema,
  LauncherContinueInputSchema,
  LauncherDraftIdSchema,
  LauncherDraftSchema,
  LauncherEarlierSchema,
  LauncherLaunchInputSchema,
  LauncherLaunchResultSchema,
  LauncherMachinesSchema,
  LauncherModelsSchema,
  LauncherOptionsSchema,
  LauncherSignInInputSchema,
  LauncherSignInResultSchema,
  LauncherSignOutResultSchema,
  LauncherSourceSchema,
} from '../domain/launcher';
import { LauncherModelReferenceSchema } from '../domain/launcher-catalog';
import {
  LauncherAddedProjectSchema,
  LauncherNewProjectSchema,
  LauncherProjectsInputSchema,
  LauncherProjectsSchema,
} from '../domain/launcher-projects';
import { invokeChannel } from './define';

export const launcherInvokeChannels = {
  'local.launcher.connection': invokeChannel(z.undefined(), LauncherConnectionSchema),
  'local.launcher.signIn': invokeChannel(LauncherSignInInputSchema, LauncherSignInResultSchema),
  'local.launcher.cancelSignIn': invokeChannel(z.undefined(), OkResponseSchema),
  'local.launcher.signOut': invokeChannel(z.undefined(), LauncherSignOutResultSchema),
  'local.launcher.open': invokeChannel(LauncherSourceSchema, LauncherDraftSchema),
  'local.launcher.options': invokeChannel(
    z.object({ draftId: LauncherDraftIdSchema }),
    LauncherOptionsSchema,
  ),
  'local.launcher.ownOptions': invokeChannel(z.undefined(), LauncherOptionsSchema),
  'local.launcher.refreshMachines': invokeChannel(z.undefined(), LauncherMachinesSchema),
  'local.launcher.catalog': invokeChannel(LauncherCatalogInputSchema, LauncherCatalogSchema),
  'local.launcher.refreshProjects': invokeChannel(
    LauncherProjectsInputSchema,
    LauncherProjectsSchema,
  ),
  'local.launcher.addProject': invokeChannel(LauncherNewProjectSchema, LauncherAddedProjectSchema),
  'local.launcher.models': invokeChannel(z.undefined(), LauncherModelsSchema),
  'local.launcher.defaultModel': invokeChannel(
    z.undefined(),
    LauncherModelReferenceSchema.nullable(),
  ),
  'local.launcher.setDefaultModel': invokeChannel(
    LauncherModelReferenceSchema,
    LauncherModelReferenceSchema,
  ),
  'local.launcher.reconcile': invokeChannel(
    z.object({ draftId: LauncherDraftIdSchema }),
    LauncherEarlierSchema,
  ),
  'local.launcher.continueLaunch': invokeChannel(
    LauncherContinueInputSchema,
    LauncherLaunchResultSchema,
  ),
  'local.launcher.launch': invokeChannel(LauncherLaunchInputSchema, LauncherLaunchResultSchema),
};
