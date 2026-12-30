// @vitest-environment jsdom
import './support/node-abort-globals';
import { demoChatIds } from '@relay/client/demo';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setUi } from '../../src/renderer/src/state/ui-store';
import { openThreadBySubject } from '../../src/renderer/test/features-support';
import { chooseMenuItem, openMessageMenu } from '../../src/renderer/test/support/messenger';
import { resetStores } from '../../src/renderer/test/support/render-app';
import {
  choose,
  chosen,
  click,
  type LauncherFixture,
  launchFromMail,
  openMailMenu,
  readyDialog,
  startLauncherFixture,
} from './support/launcher-app';

const LAUNCH = 't3_thread_launch';
const ITEM = 'Odovzdať agentovi…';
const SLACK_TEXT = 'Zákazník schválil nový košík';

let app: LauncherFixture;

const button = (dialog: HTMLElement, name: string): HTMLButtonElement =>
  within(dialog).getByRole<HTMLButtonElement>('button', { name });

const start = async (dialog: HTMLElement, name = 'Spustiť'): Promise<void> => {
  await waitFor(() => {
    expect(button(dialog, name).disabled).toBe(false);
  });
  click(button(dialog, name));
};

const openGeneral = (): void => {
  act(() => {
    setUi({ openConversationId: demoChatIds.general });
  });
};

beforeEach(async () => {
  resetStores();
  app = await startLauncherFixture();
  await app.harness.signIn();
});

afterEach(async () => {
  resetStores();
  await app.close();
});

describe('Odovzdať agentovi from a mail', () => {
  it('shows the text first, starts the thread and links to it', async () => {
    await app.show();
    const dialog = await launchFromMail();
    const preview = within(dialog).getByRole('region', { name: 'Text pre agenta' });

    expect(preview.textContent).toContain('tomas.balaz@firma.sk');
    expect(app.t3.callsTo(LAUNCH)).toHaveLength(0);
    await start(dialog);

    expect(
      await within(dialog).findByText(/Vlákno beží v projekte Ukážkový projekt/),
    ).toBeDefined();
    expect(app.t3.threads).toHaveLength(1);
    click(button(dialog, 'Otvoriť vlákno'));
    expect(app.opened).toHaveLength(1);
    expect(app.opened[0]).toContain(encodeURIComponent(app.t3.threads[0]?.threadId ?? '-'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('remembers the choice for the sender and offers it next time', async () => {
    app.t3.linkMachine({ environmentId: 'env-mac', label: 'Mac' });
    await app.show();
    const first = await launchFromMail();
    choose(first, 'Kde', 'Mac');
    await waitFor(() => {
      expect(chosen(first, 'Čo spraviť')).toBe('Iba skontrolovať');
    });
    choose(first, 'Čo spraviť', 'Navrhnúť opravu');
    await start(first, 'Spustiť a zapamätať');
    await within(first).findByText(/Vlákno beží/);
    click(button(first, 'Zavrieť'));

    const second = await launchFromMail();

    expect(chosen(second, 'Kde')).toBe('Mac');
    expect(chosen(second, 'Čo spraviť')).toBe('Navrhnúť opravu');
  });

  it('starts once with the keyboard even when the shortcut is pressed twice', async () => {
    await app.show();
    const dialog = await launchFromMail();
    await waitFor(() => {
      expect(button(dialog, 'Spustiť').disabled).toBe(false);
    });
    act(() => {
      fireEvent.keyDown(button(dialog, 'Spustiť'), { key: 'Enter', metaKey: true });
      fireEvent.keyDown(dialog.querySelector('[data-launch-start]') ?? dialog, {
        key: 'Enter',
        metaKey: true,
      });
    });

    await within(dialog).findByText(/Vlákno beží/);
    expect(app.t3.callsTo(LAUNCH)).toHaveLength(1);
    act(() => {
      fireEvent.keyDown(document.activeElement ?? dialog, { key: 'Escape' });
    });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('verifies an unconfirmed launch instead of starting another thread', async () => {
    app.t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups: 2 });
    await app.show();
    const dialog = await launchFromMail();
    await start(dialog);

    expect((await within(dialog).findByRole('alert')).textContent).toContain(
      'Toto zadanie možno už beží',
    );
    expect(within(dialog).queryByRole('button', { name: 'Spustiť' })).toBeNull();
    act(() => {
      fireEvent.keyDown(within(dialog).getByLabelText('Čo spraviť'), {
        key: 'Enter',
        metaKey: true,
      });
    });
    click(button(dialog, 'Overiť znova'));

    await within(dialog).findByText('Z tejto správy už vzniklo vlákno.');
    expect(button(dialog, 'Otvoriť vlákno')).toBeDefined();
    expect(button(dialog, 'Spustiť ďalšie')).toBeDefined();
    expect(app.t3.callsTo(LAUNCH)).toHaveLength(1);
  });

  it('asks about the unconfirmed launch again when the mail is reopened', async () => {
    app.t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups: 4 });
    await app.show();
    const first = await launchFromMail();
    await start(first);
    await within(first).findByRole('button', { name: 'Overiť znova' });
    click(button(first, 'Zavrieť'));
    app.harness.clock.advance(1000);

    const second = await launchFromMail();
    await within(second).findByRole('button', { name: 'Overiť znova' });
    choose(second, 'Čo spraviť', 'Navrhnúť opravu');
    await start(second, 'Spustiť aj tak');

    await within(second).findByText(/Vlákno beží v projekte/);
    expect(app.t3.threads).toHaveLength(2);
  });

  it('links the earlier thread and starts another only on request', async () => {
    await app.show();
    const first = await launchFromMail();
    await start(first);
    await within(first).findByText(/Vlákno beží/);
    click(button(first, 'Zavrieť'));

    const second = await launchFromMail();
    await within(second).findByText('Z tejto správy už vzniklo vlákno.');
    act(() => {
      fireEvent.keyDown(within(second).getByLabelText('Čo spraviť'), {
        key: 'Enter',
        metaKey: true,
      });
    });
    click(button(second, 'Otvoriť vlákno'));
    expect(app.opened[0]).toContain(encodeURIComponent(app.t3.threads[0]?.threadId ?? '-'));
    expect(within(second).queryByRole('button', { name: 'Spustiť' })).toBeNull();
    expect(app.t3.threads).toHaveLength(1);

    await start(second, 'Spustiť ďalšie');
    await within(second).findByText(/Vlákno beží/);
    expect(app.t3.threads).toHaveLength(2);
  });

  it('warns about an incomplete machine list and keeps the choice when it is refreshed', async () => {
    app.t3.linkMachine({ environmentId: 'env-mac', label: 'Mac' });
    app.t3.failNext('t3_environment_links', {
      type: 'tool-error',
      code: 'orchestration_error',
      message: 'Links are not available',
    });
    await app.show();
    const dialog = await launchFromMail();
    choose(dialog, 'Čo spraviť', 'Navrhnúť opravu');
    expect(within(dialog).getByText(/Zoznam strojov nemusí byť úplný/)).toBeDefined();

    click(button(dialog, 'Obnoviť zoznam'));

    await within(dialog).findByRole('option', { name: 'Mac' });
    expect(within(dialog).queryByRole('button', { name: 'Obnoviť zoznam' })).toBeNull();
    expect(chosen(dialog, 'Kde')).toBe('Tento počítač');
    expect(chosen(dialog, 'Čo spraviť')).toBe('Navrhnúť opravu');
  });

  it('keeps the form after a refused launch so that the choice can change', async () => {
    app.t3.failNext(LAUNCH, {
      type: 'tool-error',
      code: 'provider_unavailable',
      message: 'Provider unavailable',
    });
    await app.show();
    const dialog = await launchFromMail();
    await start(dialog);

    expect((await within(dialog).findByRole('alert')).textContent).toContain('Vlákno');
    choose(dialog, 'Čo spraviť', 'Navrhnúť opravu');
    await start(dialog);

    await within(dialog).findByText(/Vlákno beží/);
    expect(app.t3.threads).toHaveLength(1);
  });

  it('tells the result in a toast when the dialog was closed during the launch', async () => {
    app.t3.failNext(LAUNCH, { type: 'delay', milliseconds: 100 });
    await app.show();
    const dialog = await launchFromMail();
    await start(dialog);
    click(button(dialog, 'Zavrieť'));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await screen.findByText('Vlákno beží v projekte Ukážkový projekt.')).toBeDefined();
  });

  it('locks the choices and leads to the sign-in when T3 Code forgot the access', async () => {
    app.t3.revokeTokens();
    await app.show();
    const menu = await openMailMenu('Obed v piatok?');
    click(within(menu).getByRole('menuitem', { name: ITEM }));
    const dialog = await screen.findByRole('dialog', { name: 'Odovzdať agentovi' });

    const signIn = await within(dialog).findByRole('button', { name: 'Prihlásiť sa' });
    for (const label of ['Projekt', 'Kde', 'Agent', 'Model', 'Čo spraviť']) {
      expect(chosen(dialog, label)).toBe('Nedostupné');
      expect(within(dialog).getByRole('combobox', { name: label })).toHaveProperty(
        'disabled',
        true,
      );
    }
    expect(dialog.textContent).not.toContain('Načítavam');
    click(signIn);

    expect(await within(dialog).findByLabelText('Párovací kód')).toBeDefined();
    expect(dialog.textContent).toContain('T3 Code už prihlásenie Relay neuznáva.');
  });

  it('is available in the command palette for the open mail', async () => {
    await app.show();
    await openThreadBySubject('Obed v piatok?');
    act(() => {
      fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true });
    });
    const palette = await screen.findByRole('dialog', { name: 'Príkazy' });
    act(() => {
      fireEvent.change(within(palette).getByRole('combobox', { name: 'Hľadať príkaz' }), {
        target: { value: 'odovzdat agentovi' },
      });
    });
    click(within(palette).getByRole('option', { name: /Odovzdať agentovi/ }));

    expect((await readyDialog()).textContent).toContain('Obed v piatok?');
  });
});

describe('Odovzdať agentovi from Slack', () => {
  it('sends one message, or the whole thread after a switch', async () => {
    await app.show();
    openGeneral();
    await chooseMenuItem(SLACK_TEXT, ITEM);
    const dialog = await readyDialog();
    const preview = () => within(dialog).getByRole('region', { name: 'Text pre agenta' });
    expect(within(preview()).getAllByRole('article')).toHaveLength(1);

    click(within(dialog).getByRole('radio', { name: 'Celé vlákno' }));
    await waitFor(() => {
      expect(within(preview()).getAllByRole('article').length).toBeGreaterThan(1);
    });
    const shown = within(preview()).getAllByRole('article').length;
    choose(dialog, 'Projekt', 'Ukážkový projekt');
    await start(dialog);

    await within(dialog).findByText(/Vlákno beží/);
    expect(shown).toBeGreaterThan(1);
    expect(app.t3.threads).toHaveLength(1);
    expect(app.t3.threads[0]?.message).toContain('slack');
  });
});

describe('Odovzdať agentovi when the feature is off', () => {
  it('is missing in the menus', async () => {
    await app.show({ launcher: false });
    const mailMenu = await openMailMenu('Obed v piatok?');
    expect(within(mailMenu).queryByRole('menuitem', { name: ITEM })).toBeNull();
    act(() => {
      fireEvent.keyDown(mailMenu, { key: 'Escape' });
    });

    openGeneral();
    const slackMenu = await openMessageMenu(SLACK_TEXT);
    expect(within(slackMenu).queryByRole('menuitem', { name: ITEM })).toBeNull();
  });
});
