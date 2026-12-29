import { defaultDeviceFeatures, type DeviceFeatures } from '@relay/shared';
import { useDeviceSettings } from './use-device-settings';

const ALL_OFF: DeviceFeatures = defaultDeviceFeatures();

export const useDeviceFeatures = (): DeviceFeatures =>
  useDeviceSettings().data?.features ?? ALL_OFF;
