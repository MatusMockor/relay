import { z } from 'zod';

export const DeviceFeaturesSchema = z.object({
  chat: z.boolean().default(false),
  discord: z.boolean().default(false),
  launcher: z.boolean().default(false),
  agentOverview: z.boolean().default(false),
});
export type DeviceFeatures = z.infer<typeof DeviceFeaturesSchema>;
export type DeviceFeature = keyof DeviceFeatures;

export const DeviceFeaturesPatchSchema = z.object({
  chat: z.boolean().optional(),
  discord: z.boolean().optional(),
  launcher: z.boolean().optional(),
  agentOverview: z.boolean().optional(),
});
export type DeviceFeaturesPatch = z.infer<typeof DeviceFeaturesPatchSchema>;

export const defaultDeviceFeatures = (): DeviceFeatures => ({
  chat: false,
  discord: false,
  launcher: false,
  agentOverview: false,
});

export const mergeDeviceFeatures = (
  current: DeviceFeatures,
  patch: DeviceFeaturesPatch | undefined,
): DeviceFeatures => ({
  chat: patch?.chat ?? current.chat,
  discord: patch?.discord ?? current.discord,
  launcher: patch?.launcher ?? current.launcher,
  agentOverview: patch?.agentOverview ?? current.agentOverview,
});
