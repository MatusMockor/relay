// @vitest-environment jsdom
import './support/node-abort-globals';
import { FakeT3Server, fakeProvider } from '@relay/agent-launch/testing';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setUi } from '../../src/renderer/src/state/ui-store';
import { resetStores } from '../../src/renderer/test/support/render-app';
import { PAIRING_CODE } from '../main/support/launcher-harness';
import {
  choose,
  chosen,
  click,
  type LauncherFixture,
  openMailMenu,
  startLauncherFixture,
} from './support/launcher-app';

let app: LauncherFixture;

const openAgents = async (): Promise<HTMLElement> => {
  act(() => {
    setUi({ overlay: { kind: 'settings', section: 'agents', adding: false } });
  });
  return screen.findByRole('dialog', { name: 'Nastavenia' });
};

const type = (label: string, value: string): void => {
  act(() => {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  });
};

beforeEach(async () => {
  resetStores();
  app = await startLauncherFixture();
});

afterEach(async () => {
  resetStores();
  await app.close();
});

describe('T3 Code sign-in in the settings', () => {
  it('signs in with a hidden pairing code, shows the expiry and signs out', async () => {
    app.t3.addPairingCode(PAIRING_CODE);
    await app.show();
    const settings = await openAgents();
    await within(settings).findByLabelText('Adresa T3 servera');
    expect(within(settings).getByText(/vlastné prihlásenie, oddelené od prehľadu/)).toBeDefined();
    expect(screen.getByLabelText('Párovací kód').getAttribute('type')).toBe('password');

    type('Adresa T3 servera', app.t3.mcpUrl);
    type('Párovací kód', PAIRING_CODE);
    click(within(settings).getByRole('button', { name: 'Prihlásiť' }));

    expect(await within(settings).findByText(/Prihlásenie platí do/)).toBeDefined();
    expect(within(settings).getByText(/môže len čítať a navrhovať/)).toBeDefined();
    expect(screen.queryByLabelText('Párovací kód')).toBeNull();
    click(within(settings).getByRole('button', { name: 'Odhlásiť' }));

    expect(await within(settings).findByText('Relay nie je prihlásený.')).toBeDefined();
    expect(app.t3.state.sessions.size).toBe(0);
  });

  it('explains wrong input and a refused code, and forgets the typed code', async () => {
    await app.show();
    const settings = await openAgents();
    await within(settings).findByLabelText('Adresa T3 servera');
    type('Adresa T3 servera', 'http://t3.example.com');
    click(within(settings).getByRole('button', { name: 'Prihlásiť' }));

    expect(within(settings).getByText(/ktorá začína https/)).toBeDefined();
    expect(within(settings).getByText('Zadaj párovací kód.')).toBeDefined();

    type('Adresa T3 servera', app.t3.mcpUrl);
    type('Párovací kód', 'NESPRAVNY');
    click(within(settings).getByRole('button', { name: 'Prihlásiť' }));

    expect((await within(settings).findByRole('alert')).textContent).toContain('neprijal');
    const code = screen.getByLabelText<HTMLInputElement>('Párovací kód');
    expect(code.value).toBe('');
    await waitFor(() => {
      expect(document.activeElement).toBe(code);
    });
  });

  it('returns to the address when no T3 Code answers there', async () => {
    await app.show();
    const settings = await openAgents();
    await within(settings).findByLabelText('Adresa T3 servera');
    type('Adresa T3 servera', 'http://127.0.0.1:1/mcp');
    type('Párovací kód', PAIRING_CODE);
    click(within(settings).getByRole('button', { name: 'Prihlásiť' }));

    await within(settings).findByRole('alert');
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByLabelText('Adresa T3 servera'));
    });
  });

  it('offers the form again when T3 Code revoked an active sign-in', async () => {
    await app.harness.signIn();
    app.t3.revokeTokens();
    await app.show();
    const settings = await openAgents();
    click(await within(settings).findByRole('button', { name: 'Prihlásiť sa' }));
    app.t3.addPairingCode(PAIRING_CODE);
    type('Adresa T3 servera', app.t3.mcpUrl);
    type('Párovací kód', PAIRING_CODE);
    click(within(settings).getByRole('button', { name: 'Prihlásiť' }));

    await waitFor(() => {
      expect(screen.queryByLabelText('Párovací kód')).toBeNull();
      expect(within(settings).queryByRole('alert')).toBeNull();
    });
    expect(within(settings).getByText(/Prihlásenie platí do/)).toBeDefined();
  });

  it.each(['Nastavenia', 'Odovzdať agentovi'])(
    'gives up the sign-in when the dialog %s is closed before T3 Code answers',
    async (name) => {
      app.t3.addPairingCode(PAIRING_CODE);
      app.t3.failNext('t3_environment_links', { type: 'delay', milliseconds: 800 });
      await app.show();
      if (name === 'Nastavenia') {
        await openAgents();
      }
      if (name === 'Odovzdať agentovi') {
        const menu = await openMailMenu('Obed v piatok?');
        click(within(menu).getByRole('menuitem', { name: 'Odovzdať agentovi…' }));
      }
      const dialog = await screen.findByRole('dialog', { name });
      await within(dialog).findByLabelText('Adresa T3 servera');
      type('Adresa T3 servera', app.t3.mcpUrl);
      type('Párovací kód', PAIRING_CODE);
      click(within(dialog).getByRole('button', { name: 'Prihlásiť' }));
      await waitFor(() => {
        expect(app.t3.callsTo('t3_environment_links')).toHaveLength(1);
      });
      expect(app.t3.state.sessions.size).toBe(1);

      click(within(dialog).getByRole('button', { name: /^Zavrieť/ }));

      await waitFor(
        () => {
          expect(app.t3.state.sessions.size).toBe(0);
        },
        { timeout: 5_000 },
      );
      expect((await app.harness.call('local.launcher.connection')).state).toBe('missing');
    },
  );

  it('is hidden while the feature is off', async () => {
    await app.show({ launcher: false });
    const settings = await openAgents();

    expect(within(settings).getByRole('heading', { name: 'T3 Code' })).toBeDefined();
    expect(within(settings).queryByRole('heading', { name: 'Spúšťanie agentov' })).toBeNull();
    expect(within(settings).queryByLabelText('Adresa T3 servera')).toBeNull();
  });
});

describe('the default model in the settings', () => {
  beforeEach(() => {
    app.t3.state.local.providers = [
      fakeProvider({
        models: [
          { id: 'small', label: 'Malý' },
          { id: 'large', label: 'Veľký' },
        ],
      }),
    ];
  });

  const openSignedIn = async (): Promise<HTMLElement> => {
    await app.harness.signIn();
    await app.show();
    const settings = await openAgents();
    await within(settings).findByText('Predvolený model');
    await waitFor(() => {
      expect(chosen(settings, 'Agent')).not.toBe('Načítavam…');
    });
    return settings;
  };

  it('is not set at first and can be chosen', async () => {
    const settings = await openSignedIn();
    expect(chosen(settings, 'Agent')).toBe('Nenastavený');
    const agent = within(settings).getByRole('combobox', { name: 'Agent' });
    act(() => {
      fireEvent.change(agent, { target: { value: 'agent-1' } });
    });
    await waitFor(() => {
      expect(chosen(settings, 'Model')).toBe('Malý');
    });

    choose(settings, 'Model', 'Veľký');

    await waitFor(() => {
      expect(chosen(settings, 'Model')).toBe('Veľký');
    });
    expect(await app.harness.call('local.launcher.defaultModel')).toMatchObject({
      instanceId: 'agent-1',
      model: 'large',
    });
  });

  it('offers the models of the server Relay signed in to last', async () => {
    const settings = await openSignedIn();
    const other = await FakeT3Server.start();
    other.state.local.providers = [fakeProvider({ providerInstanceId: 'other-1' })];
    other.addPairingCode(PAIRING_CODE);
    app.harness.clock.advance(26 * 24 * 60 * 60 * 1000);
    act(() => {
      setUi({ overlay: null });
    });
    await openAgents();
    const again = screen.getByRole('dialog', { name: 'Nastavenia' });
    expect(settings.isConnected).toBe(false);
    await within(again).findByLabelText('Adresa T3 servera');

    type('Adresa T3 servera', other.mcpUrl);
    type('Párovací kód', PAIRING_CODE);
    click(within(again).getByRole('button', { name: 'Prihlásiť' }));

    await waitFor(() => {
      const agents = within(again).getByRole<HTMLSelectElement>('combobox', { name: 'Agent' });
      expect([...agents.options].map(({ value }) => value)).toContain('other-1');
    });
    await other.stop();
  });

  it('names a saved model that T3 Code no longer offers', async () => {
    await app.harness.call('local.launcher.setDefaultModel', {
      instanceId: 'agent-1',
      driverKind: 'agent',
      model: 'retired',
    });

    const settings = await openSignedIn();

    expect(chosen(settings, 'Model')).toBe('retired (nie je v zozname)');
  });
});
