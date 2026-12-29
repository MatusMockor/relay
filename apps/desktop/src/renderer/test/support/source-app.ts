import type { DeviceSettings } from '@relay/shared';
import { DEFAULT_DEVICE_SETTINGS } from '@relay/shared';
import { act, fireEvent, screen } from '@testing-library/react';
import { useUiStore } from '../../src/state/ui-store';
import { renderApp, storageWith } from './render-app';

type RenderOptions = Omit<NonNullable<Parameters<typeof renderApp>[0]>, 'storage'>;

export interface SourceOptions extends RenderOptions {
  readonly features?: Partial<DeviceSettings['features']>;
  readonly discord?: DeviceSettings['discord'];
}

export const renderSources = async ({
  features = {},
  discord = DEFAULT_DEVICE_SETTINGS.discord,
  ...options
}: SourceOptions = {}) => {
  const storage = storageWith({
    mode: 'local',
    features: { ...DEFAULT_DEVICE_SETTINGS.features, ...features },
    discord,
  });
  const app = renderApp({ ...options, storage });
  await screen.findByRole('listbox', { name: 'Konverzácie' });
  act(() => {
    useUiStore.setState({ leftUser: true });
  });
  return { ...app, storage };
};

export const press = (...keys: readonly string[]): void => {
  keys.forEach((key) => {
    fireEvent.keyDown(document.body, { key });
  });
};
