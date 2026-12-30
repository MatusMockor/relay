// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { discordFolder } from '../src/state/folders';
import { useUiStore } from '../src/state/ui-store';
import { startedCheck } from './support/discord-checks';
import { COMMUNITY, FIXES, openHome, runService } from './support/discord-home';
import { DiscordHomeBridgeStub } from './support/discord-home-bridge';
import { service, signedIn } from './support/discord-launch-bridge';
import { resetStores } from './support/render-app';

const press = (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }));
};

const pressWhenReady = async (name: string) => {
  fireEvent.click(await screen.findByRole('button', { name }));
};

const fill = (label: string, value: string) => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};

const openedSection = () => useUiStore.getState().overlay;

const shortcuts = () =>
  within(screen.getByRole('region', { name: 'Skratky' }))
    .getAllByRole('listitem')
    .map((item) => item.textContent);

describe('the Discord page', () => {
  let stub: DiscordHomeBridgeStub;

  beforeEach(() => {
    resetStores();
    stub = new DiscordHomeBridgeStub();
  });
  afterEach(resetStores);

  describe('shortcuts', () => {
    beforeEach(() => {
      runService(stub);
    });

    it('open their place in Relay', async () => {
      openHome(stub, { shortcuts: [FIXES, COMMUNITY] });
      await pressWhenReady('Komunita');

      expect(useUiStore.getState().folder).toEqual(discordFolder('community'));
    });

    it('are added from a pasted link', async () => {
      openHome(stub, { shortcuts: [FIXES] });
      await pressWhenReady('Pridať skratku');
      expect(document.activeElement).toBe(screen.getByLabelText('Odkaz alebo ID servera'));
      press('Pridať');
      expect(await screen.findByText('Zadaj názov s najviac 100 znakmi')).toBeDefined();

      fill('Odkaz alebo ID servera', 'https://discord.com/channels/123456789012345679');
      fill('Názov', 'Rozlet');
      press('Pridať');

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull();
      });
      expect(shortcuts()).toEqual(['Vývojári - opravy', 'Rozlet', 'Pridať skratku']);
    });

    it('are changed in place and cannot repeat another one', async () => {
      openHome(stub, { shortcuts: [FIXES, COMMUNITY] });
      await pressWhenReady('Upraviť skratku Vývojári - opravy');
      fill('Odkaz alebo ID servera', `https://discord.com/channels/${COMMUNITY.serverId}`);
      press('Uložiť');
      expect(await screen.findByText('Túto skratku už máš')).toBeDefined();

      fill('Odkaz alebo ID servera', FIXES.serverId);
      fill('Názov', 'Opravy');
      press('Uložiť');

      await waitFor(() => {
        expect(shortcuts()).toEqual(['Opravy', 'Komunita', 'Pridať skratku']);
      });
    });

    it('are removed from their edit window', async () => {
      openHome(stub, { shortcuts: [FIXES, COMMUNITY] });
      await pressWhenReady('Upraviť skratku Komunita');
      press('Odstrániť');

      await waitFor(() => {
        expect(shortcuts()).toEqual(['Vývojári - opravy', 'Pridať skratku']);
      });
    });
  });

  describe('the service', () => {
    const status = () => screen.findByRole('status', { name: 'Stav služby' });

    beforeEach(() => {
      runService(stub);
      stub.checks = [startedCheck('one')];
    });

    it('says that it runs and leads to its settings', async () => {
      openHome(stub);
      expect((await status()).textContent).toContain('Beží');
      press('Nastavenia služby');

      expect(openedSection()).toMatchObject({ kind: 'settings', section: 'discordLaunch' });
    });

    it('is turned on directly', async () => {
      stub.launch.change({ enabled: false, service: service() });
      openHome(stub);
      expect((await status()).textContent).toContain('Vypnuté');
      press('Zapnúť');

      await waitFor(() => {
        expect(stub.launch.sent('setEnabled')).toEqual([{ enabled: true }]);
        expect(screen.queryByRole('button', { name: 'Zapnúť' })).toBeNull();
      });
    });

    it('shows why it could not be turned on', async () => {
      stub.launch.change({ enabled: false, service: service() });
      openHome(stub);
      await status();
      stub.launch.failure = 'Služba už beží inde.';
      press('Zapnúť');

      expect((await screen.findByRole('alert')).textContent).toBe('Služba už beží inde.');
    });

    it('is started again after an error', async () => {
      const lastProblem = { at: '2026-12-29T11:00:00.000Z', message: 'Discord token odmietol.' };
      stub.launch.change({ service: service({ state: 'error', lastProblem }) });
      openHome(stub);
      expect((await status()).textContent).toContain('Discord token odmietol.');
      press('Skúsiť znova');

      await waitFor(() => {
        expect(stub.launch.sent('restart')).toHaveLength(1);
      });
    });

    it.each([
      ['a missing sign-in', { connection: { ...signedIn, state: 'missing' as const } }],
      ['an expired sign-in', { service: service({ state: 'sign-in-required' }) }],
    ])('leads to its setup with %s', async (_name, change) => {
      stub.launch.change(change);
      openHome(stub);
      expect((await status()).textContent).toContain('Nedokončené');
      press('Dokončiť nastavenie');

      expect(openedSection()).toMatchObject({ section: 'discordLaunch' });
    });

    it('leads to its setup when only shortcuts are there', async () => {
      stub.checks = [];
      stub.launch.change({ application: null, enabled: false, service: service() });
      openHome(stub, { shortcuts: [FIXES] });
      expect((await status()).textContent).toContain('Nenastavené');
      press('Nastaviť službu');

      expect(openedSection()).toMatchObject({ section: 'discordLaunch' });
    });

    it('mentions commands that Relay has not registered', async () => {
      const { application } = stub.launch.state;
      expect(application).not.toBeNull();
      stub.launch.change({
        application: application === null ? null : { ...application, commandsRegistered: false },
      });
      openHome(stub);

      expect((await status()).textContent).toContain('zaregistruj ho v nastaveniach služby');
    });

    it('offers to show T3 Code when it is hidden, and keeps the checks', async () => {
      openHome(stub, { hiddenSources: ['t3'] });
      expect(await screen.findByText(/Správa one/)).toBeDefined();
      press('Zobraziť T3 Code');

      expect((await status()).textContent).toContain('Beží');
    });
  });

  describe('with nothing set up', () => {
    it('says what to do and offers both ways', async () => {
      openHome(stub);
      expect(await screen.findByText(/Pridaj si skratku na server alebo kanál/)).toBeDefined();
      expect(screen.queryByRole('region', { name: 'Skratky' })).toBeNull();

      press('Nastaviť kontroly');
      expect(openedSection()).toMatchObject({ section: 'discordLaunch' });
      press('Pridať skratku');
      expect(screen.getByRole('dialog', { name: 'Pridať skratku' })).toBeDefined();
    });

    it('offers only shortcuts in the browser', async () => {
      openHome(null);

      expect(await screen.findByRole('button', { name: 'Pridať skratku' })).toBeDefined();
      expect(screen.queryByRole('button', { name: 'Nastaviť kontroly' })).toBeNull();
    });
  });

  it('says in the browser that checks need the desktop app', async () => {
    openHome(null, { shortcuts: [FIXES] });

    expect(await screen.findByText(/iba aplikácia Relay pre počítač/)).toBeDefined();
  });

  it('reads no checks while Discord is hidden', async () => {
    runService(stub);
    stub.checks = [startedCheck('one')];
    openHome(stub, { hiddenSources: ['discord'] });
    await screen.findByRole('status', { name: 'Stav služby' });
    await act(() => Promise.resolve());

    expect(stub.following).toBe(0);
    expect(screen.queryByText(/Správa one/)).toBeNull();
  });
});
