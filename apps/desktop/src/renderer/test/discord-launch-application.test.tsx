// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DiscordLaunchSection } from '../src/features/settings/sections/DiscordLaunchSection';
import {
  APPLICATION_ID,
  DiscordLaunchBridgeStub,
  foundApplication,
  OWNER_ID,
  savedApplication,
} from './support/discord-launch-bridge';
import { fill, press, TOKEN, verifyToken } from './support/discord-launch-forms';
import { renderAgents } from './support/render-agents';
import { resetStores } from './support/render-app';

describe('the Discord application in the settings', () => {
  let discord: DiscordLaunchBridgeStub;

  const open = (): string[] => renderAgents(<DiscordLaunchSection />, { bridge: discord.bridge });

  beforeEach(() => {
    resetStores();
    discord = new DiscordLaunchBridgeStub();
  });
  afterEach(resetStores);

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
});
