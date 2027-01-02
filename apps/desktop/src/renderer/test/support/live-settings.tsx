import type { DeviceSettings, DeviceSettingsPatch } from '@relay/shared';
import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import { act } from '@testing-library/react';
import { useEffect } from 'react';
import { expect } from 'vitest';
import { useSaveDeviceSettings } from '../../src/data/hooks/use-device-settings';
import { AGENT_SETUP_QUERY } from '../../src/features/agents/agent-overview-cache';

interface Live {
  readonly save: (patch: DeviceSettingsPatch) => Promise<DeviceSettings>;
  readonly queries: QueryClient;
}

const live: { current: Live | null } = { current: null };

export function LiveSettings() {
  const save = useSaveDeviceSettings();
  const queries = useQueryClient();
  useEffect(() => {
    live.current = { save, queries };
    return () => {
      live.current = null;
    };
  }, [save, queries]);
  return null;
}

export const hideSources = async (...hidden: DeviceSettings['hiddenSources']): Promise<void> => {
  expect(live.current).not.toBeNull();
  await act(async () => {
    await live.current?.save({ hiddenSources: hidden });
  });
};

export const rereadSetup = async (): Promise<void> => {
  expect(live.current).not.toBeNull();
  await act(async () => {
    await live.current?.queries.invalidateQueries({ queryKey: AGENT_SETUP_QUERY });
  });
};
