// @vitest-environment jsdom
import './support/node-abort-globals';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { INBOX } from '../../src/renderer/src/state/folders';
import { useToastStore } from '../../src/renderer/src/state/toast-store';
import { setUi, useUiStore } from '../../src/renderer/src/state/ui-store';
import { discordDesktops, openDiscord as open } from './support/discord-desktop';

describe('forgetting Discord', () => {
  const startDesktop = discordDesktops();

  it('forgets the profile only after a confirmation and returns to the inbox', async () => {
    const { platform, profile } = await startDesktop();
    setUi({ folder: { kind: 'view', view: 'drafts' } });
    open(platform);
    await waitFor(() => {
      expect(profile.views[0]?.visible).toBe(true);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Odhlásiť a zabudnúť' }));
    const dialog = await screen.findByRole('alertdialog');
    await waitFor(() => {
      expect(profile.views[0]?.visible).toBe(false);
    });
    expect(profile.openViewsAtClear).toEqual([]);
    fireEvent.click(within(dialog).getByRole('button', { name: /Odhlásiť a zabudnúť/ }));
    await waitFor(() => {
      expect(profile.openViewsAtClear).toEqual([0]);
    });
    await waitFor(() => {
      expect(useUiStore.getState().folder).toEqual(INBOX);
    });
    expect(useToastStore.getState().toast?.message).toBe(
      'Discord je odhlásený a jeho dáta sú zmazané',
    );
  });

  it('stays where the owner went while the data was being cleared', async () => {
    const { platform, profile } = await startDesktop();
    let finishClear: () => void = () => undefined;
    profile.nextClear = () =>
      new Promise((resolve) => {
        finishClear = resolve;
      });
    const { unmount } = open(platform);
    fireEvent.click(screen.getByRole('button', { name: 'Odhlásiť a zabudnúť' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /Odhlásiť a zabudnúť/ }));
    await waitFor(() => {
      expect(profile.openViewsAtClear).toEqual([0]);
    });
    unmount();
    setUi({ folder: { kind: 'view', view: 'drafts' } });
    finishClear();
    await waitFor(() => {
      expect(useToastStore.getState().toast?.message).toBe(
        'Discord je odhlásený a jeho dáta sú zmazané',
      );
    });
    expect(useUiStore.getState().folder).toEqual({ kind: 'view', view: 'drafts' });
  });
});
