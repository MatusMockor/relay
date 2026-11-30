import type { PluginListenerHandle } from '@capacitor/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CapacitorMobilePlatform } from '../src/platform/CapacitorMobilePlatform';

const { addListener } = vi.hoisted(() => ({
  addListener:
    vi.fn<(event: string, listener: () => void) => Promise<{ remove: () => Promise<void> }>>(),
}));

vi.mock('@capacitor/app', () => ({ App: { addListener } }));

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('background listener registration', () => {
  const remove = vi.fn<() => Promise<void>>();
  const platform = new CapacitorMobilePlatform();

  beforeEach(() => {
    addListener.mockReset();
    remove.mockReset().mockResolvedValue(undefined);
  });

  it('removes a listener that is already registered', async () => {
    addListener.mockResolvedValue({ remove });
    const unsubscribe = platform.onBackground(() => undefined);
    await settle();
    expect(addListener.mock.calls[0]?.[0]).toBe('pause');
    expect(remove).not.toHaveBeenCalled();
    unsubscribe();
    unsubscribe();
    await settle();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('removes a listener that is registered after the unsubscribe', async () => {
    let register: (handle: PluginListenerHandle) => void = () => undefined;
    addListener.mockReturnValue(
      new Promise((resolve) => {
        register = resolve;
      }),
    );
    const listener = vi.fn();
    platform.onBackground(listener)();
    await settle();
    expect(remove).not.toHaveBeenCalled();
    register({ remove });
    await settle();
    expect(remove).toHaveBeenCalledTimes(1);
    addListener.mock.calls[0]?.[1]();
    expect(listener).not.toHaveBeenCalled();
  });

  it('handles a rejected registration with and without an unsubscribe', async () => {
    addListener.mockImplementation(() => Promise.reject(new Error('registration')));
    platform.onBackground(() => undefined);
    platform.onBackground(() => undefined)();
    await settle();
    expect(addListener).toHaveBeenCalledTimes(2);
  });

  it('handles a rejected removal', async () => {
    remove.mockImplementation(() => Promise.reject(new Error('removal')));
    addListener.mockResolvedValue({ remove });
    platform.onBackground(() => undefined)();
    await settle();
    expect(remove).toHaveBeenCalledTimes(1);
  });
});
