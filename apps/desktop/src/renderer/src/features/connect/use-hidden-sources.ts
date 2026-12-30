import type { SourceKey } from '@relay/shared';
import { useDeviceSettings } from '../../data/hooks/use-device-settings';

const NONE: readonly SourceKey[] = [];

export const useHiddenSources = (): readonly SourceKey[] =>
  useDeviceSettings().data?.hiddenSources ?? NONE;
