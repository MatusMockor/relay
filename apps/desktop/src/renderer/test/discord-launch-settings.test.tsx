// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SLOW_AFTER_MS } from '../src/features/discord-launch/use-slow-connection';
import { DiscordLaunchSection } from '../src/features/settings/sections/DiscordLaunchSection';
import {
  agent,
  APPLICATION_ID,
  DiscordLaunchBridgeStub,
  foundApplication,
  OWNER_ID,
  savedApplication,
  SERVER_URL,
  service,
  signedIn,
} from './support/discord-launch-bridge';
import { NOW, renderAgents } from './support/render-agents';
import { resetStores } from './support/render-app';

const TOKEN = 'fake.discord-token_value';

const fill = (label: string, value: string) => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};

const press = (name: string, scope: HTMLElement = document.body) => {
  fireEvent.click(within(scope).getByRole('button', { name }));
};

const verifyToken = async () => {
  await screen.findByRole('form', { name: 'Token Discord bota' });
  fill('Token bota', TOKEN);
  press('Overiť');
  return screen.findByRole('region', { name: 'Aplikácia Môj most' });
};

describe('launching from Discord in the settings', () => {
  let discord: DiscordLaunchBridgeStub;

  const open = (): string[] =>
    renderAgents(<DiscordLaunchSection />, { bridge: discord.bridge, launcher: true });

  beforeEach(() => {
    resetStores();
    discord = new DiscordLaunchBridgeStub();
  });
  afterEach(resetStores);

  it('says when the commands do not answer and stays off until an application is saved', async () => {
    open();
    const toggle = await screen.findByRole('switch', { name: 'Spúšťanie z Discordu' });

    expect(toggle).toHaveProperty('disabled', true);
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(
      screen.getByText(/Keď ho zavrieš alebo počítač spí, príkazy v Discorde neodpovedajú/),
    ).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Zaregistrovať príkazy' })).toBeNull();
    expect(screen.queryByRole('switch', { name: /Povoliť úpravy/ })).toBeNull();
  });

  it('is hidden behind the launching feature', async () => {
    renderAgents(<DiscordLaunchSection />, { bridge: discord.bridge, launcher: false });

    expect(await screen.findByText(/Táto funkcia je vypnutá/)).toBeDefined();
    expect(discord.calls).toEqual([]);
  });

  it('verifies a hidden token, lists the problems and saves after the confirmation', async () => {
    discord.verification = foundApplication({
      concerns: [
        { setting: 'public-bot', state: 'wrong' },
        { setting: 'user-install', state: 'unverified' },
      ],
    });
    const opened = open();
    const card = await verifyToken();

    expect(within(card).getByText('Jana (jana)', { exact: false })).toBeDefined();
    expect(within(card).getByText(/Bot > Public Bot/)).toBeDefined();
    expect(within(card).getByText('Toto sa nepodarilo overiť, skontroluj to:')).toBeDefined();
    expect(within(card).queryByLabelText('Tvoje ID používateľa')).toBeNull();
    expect(document.body.innerHTML).not.toContain(TOKEN);
    press('Otvoriť aplikáciu v Developer Portáli', card);
    expect(opened).toEqual([`https://discord.com/developers/applications/${APPLICATION_ID}`]);
    expect(discord.sent('save')).toEqual([]);

    press('Som to ja', card);
    expect(await screen.findByRole('button', { name: 'Zmeniť token' })).toBeDefined();
    expect(discord.sent('save')).toEqual([
      { verificationId: 'verification-1', ownerId: null, confirmed: false },
    ]);
    expect(screen.queryByLabelText('Token bota')).toBeNull();
  });

  it('shows the result of an action also when no change is reported', async () => {
    discord.reportsChanges = false;
    open();
    press('Som to ja', await verifyToken());
    await screen.findByRole('button', { name: 'Zmeniť token' });
    fireEvent.click(screen.getByRole('switch', { name: 'Spúšťanie z Discordu' }));

    await waitFor(() => {
      const toggle = screen.getByRole('switch', { name: 'Spúšťanie z Discordu' });
      expect(toggle.getAttribute('aria-checked')).toBe('true');
    });
  });

  it('forgets the registration of the previous application', async () => {
    discord.state = { ...discord.state, application: savedApplication };
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Zaregistrovať príkazy' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^Zaregistrovať/ }));
    await screen.findByText(/^Zaregistrované:/);

    act(() => {
      discord.change({ application: { ...savedApplication, id: OWNER_ID, name: 'Iný most' } });
    });

    await screen.findByText(/všetky príkazy aplikácie Iný most/);
    expect(screen.queryByText(/^Zaregistrované:/)).toBeNull();
  });

  it('refuses an empty token and explains one that Discord refused', async () => {
    discord.verification = { status: 'failed', reason: 'invalid-token' };
    open();
    await screen.findByLabelText('Token bota');
    press('Overiť');
    expect(screen.getByText('Vlož token bota bez medzier.')).toBeDefined();
    expect(discord.sent('verify')).toEqual([]);

    fill('Token bota', TOKEN);
    press('Overiť');
    expect((await screen.findByRole('alert')).textContent).toContain('Discord token odmietol');
    expect(screen.getByLabelText('Token bota')).toHaveProperty('value', '');
  });

  it('asks for the user ID only when a team owns the application', async () => {
    discord.verification = foundApplication({ owner: { kind: 'team', name: 'Tím Jana' } });
    open();
    const card = await verifyToken();
    fill('Tvoje ID používateľa', '12');
    press('Som to ja', card);
    expect(within(card).getByText('ID používateľa má 17 až 20 číslic.')).toBeDefined();

    fill('Tvoje ID používateľa', ` ${OWNER_ID} `);
    press('Som to ja', card);
    await screen.findByRole('button', { name: 'Zmeniť token' });
    expect(discord.sent('save')).toMatchObject([{ ownerId: OWNER_ID }]);
  });

  it('replaces a saved token only after another question', async () => {
    discord.state = { ...discord.state, application: savedApplication };
    discord.changes = [{ kind: 'token' }];
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Zmeniť token' }));
    press('Som to ja', await verifyToken());
    const dialog = await screen.findByRole('alertdialog', { name: 'Nahradiť Discord aplikáciu?' });
    expect(dialog.textContent).toContain('Token bota: nový');
    expect(dialog.textContent).not.toContain('Služba sa vypne');
    fireEvent.click(within(dialog).getByRole('button', { name: /^Nahradiť/ }));

    await waitFor(() => {
      expect(discord.sent('save')).toMatchObject([{ confirmed: false }, { confirmed: true }]);
    });
  });

  it('checks the saved application again without asking who the owner is', async () => {
    discord.state = { ...discord.state, application: savedApplication };
    discord.verification = foundApplication({ source: 'saved', knownOwnerId: OWNER_ID });
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Overiť znova' }));

    expect(await screen.findByText('Nastavenie aplikácie je v poriadku.')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Som to ja' })).toBeNull();
    expect(discord.sent('verify')).toEqual([{ source: 'saved' }]);
  });

  it('takes a terminal setup over only on request', async () => {
    discord.state = { ...discord.state, canTakeOver: true };
    discord.verification = foundApplication({ source: 'terminal' });
    open();
    const takeOver = await screen.findByRole('button', { name: 'Prevziať nastavenie' });
    expect(screen.getByText(/Pôvodné súbory nezmení ani nezmaže/)).toBeDefined();
    expect(discord.sent('verify')).toEqual([]);

    fireEvent.click(takeOver);
    press('Som to ja', await screen.findByRole('region', { name: 'Aplikácia Môj most' }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Prevziať nastavenie' })).toBeNull();
    });
    expect(discord.sent('verify')).toEqual([{ source: 'terminal' }]);
  });

  it('registers the commands after a warning and opens the install link', async () => {
    discord.state = { ...discord.state, application: savedApplication };
    const opened = open();
    fireEvent.click(await screen.findByRole('button', { name: 'Zaregistrovať príkazy' }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog.textContent).toContain('nahradí všetky príkazy aplikácie Môj most');
    expect(discord.sent('registerCommands')).toEqual([]);
    fireEvent.click(within(dialog).getByRole('button', { name: /^Zaregistrovať/ }));

    expect(await screen.findByText(/Reštartuj Discord, aby sa zobrazili/)).toBeDefined();
    press('Pridať do Discordu');
    expect(opened).toEqual([savedApplication.installUrl]);
  });

  it('switches the service on and shows its state and last error as they change', async () => {
    discord.state = { ...discord.state, application: savedApplication, connection: signedIn };
    open();
    fireEvent.click(await screen.findByRole('switch', { name: 'Spúšťanie z Discordu' }));
    await waitFor(() => {
      expect(discord.sent('setEnabled')).toEqual([{ enabled: true }]);
    });
    const states = [
      ['running', 'Beží'],
      ['connecting', 'Pripája sa'],
      ['waiting-limit', 'Čaká na denný limit'],
      ['sign-in-required', 'Treba nové prihlásenie'],
    ] as const;
    for (const [state, text] of states) {
      act(() => {
        discord.change({ service: service({ state }) });
      });
      expect(await screen.findByText(text)).toBeDefined();
    }
    expect(screen.queryByRole('button', { name: 'Skúsiť znova' })).toBeNull();

    const lastProblem = { at: '2026-12-29T10:00:00.000Z', message: 'Discord token odmietol.' };
    act(() => {
      discord.change({ service: service({ state: 'error', lastProblem }) });
    });
    expect(await screen.findByText(/Discord token odmietol\./)).toBeDefined();
    press('Skúsiť znova');
    await waitFor(() => {
      expect(discord.sent('restart')).toHaveLength(1);
    });
  });

  it('says what to check when connecting takes longer than usual', async () => {
    discord.state = { ...discord.state, application: savedApplication, connection: signedIn };
    open();
    await screen.findByRole('switch', { name: 'Spúšťanie z Discordu' });
    const connectingFor = (elapsedMs: number) => {
      const connectingSince = new Date(NOW.getTime() - elapsedMs).toISOString();
      act(() => {
        discord.change({ service: service({ state: 'connecting', connectingSince }) });
      });
    };
    const slow = /Trvá to dlhšie než zvyčajne\. Skontroluj internet, VPN a firewall\./;

    connectingFor(0);
    expect(await screen.findByText('Služba sa pripája k Discordu.')).toBeDefined();
    connectingFor(SLOW_AFTER_MS - 100);
    expect(await screen.findByText(slow)).toBeDefined();

    act(() => {
      discord.change({ service: service({ state: 'running' }) });
    });
    await waitFor(() => {
      expect(screen.queryByText(slow)).toBeNull();
    });
  });

  it('says what a new owner loses before the replacement', async () => {
    discord.state = { ...discord.state, application: savedApplication };
    discord.changes = [
      { kind: 'value', name: 'DISCORD_OWNER_ID', before: OWNER_ID, after: APPLICATION_ID },
    ];
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Zmeniť token' }));
    press('Som to ja', await verifyToken());
    const dialog = await screen.findByRole('alertdialog', { name: 'Nahradiť Discord aplikáciu?' });

    expect(dialog.textContent).toContain('Služba sa vypne');
    expect(dialog.textContent).toContain('história sa neprenesie');
  });

  it('shows the result of the check and a failed one', async () => {
    discord.checks = [
      { name: 'Discord', status: 'ok', detail: 'token platí' },
      { name: 'Stroje', status: 'failed', detail: 'T3 Code neodpovedá' },
    ];
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Skontrolovať' }));
    const list = await screen.findByRole('list', { name: 'Výsledok kontroly' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(within(list).getByText(/T3 Code neodpovedá/)).toBeDefined();

    discord.failure = 'Službu sa nepodarilo pripraviť.';
    press('Skontrolovať');
    expect((await screen.findByRole('alert')).textContent).toBe('Službu sa nepodarilo pripraviť.');
    expect(screen.queryByRole('list', { name: 'Výsledok kontroly' })).toBeNull();
  });

  it('signs in with a pairing code and offers the live models', async () => {
    discord.agents = [agent('a'), agent('b')];
    discord.state = { ...discord.state, application: savedApplication };
    open();
    const form = await screen.findByRole('form', { name: 'Prihlásenie do T3 Code' });
    expect(within(form).getByLabelText('Adresa T3 servera')).toHaveProperty('value', SERVER_URL);
    fill('Párovací kód', 'PAIR-1234');
    press('Prihlásiť', form);

    expect(await screen.findByText(/Agent môže len čítať a navrhovať/)).toBeDefined();
    expect(discord.sent('signIn')).toEqual([{ serverUrl: SERVER_URL, pairingCode: 'PAIR-1234' }]);
    const provider = await screen.findByLabelText('Agent');
    await waitFor(() => {
      expect(within(provider).getByRole('option', { name: 'Pracovný agent' })).toBeDefined();
    });
    fireEvent.change(provider, { target: { value: 'agent-1' } });
    await waitFor(() => {
      expect(discord.sent('setDefaultModel')).toMatchObject([
        { instanceId: 'agent-1', model: 'a' },
      ]);
    });
  });
});
