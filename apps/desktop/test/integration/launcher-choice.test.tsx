// @vitest-environment jsdom
import './support/node-abort-globals';
import { demoChatIds } from '@relay/client/demo';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setUi } from '../../src/renderer/src/state/ui-store';
import { chooseMenuItem } from '../../src/renderer/test/support/messenger';
import { resetStores } from '../../src/renderer/test/support/render-app';
import { PAIRING_CODE } from '../main/support/launcher-harness';
import {
  choose,
  click,
  fieldOf,
  type LauncherFixture,
  launchFromMail,
  openMailMenu,
  readyDialog,
  startLauncherFixture,
} from './support/launcher-app';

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

const signInWith = (form: HTMLElement): void => {
  act(() => {
    fireEvent.change(within(form).getByLabelText('Adresa T3 servera'), {
      target: { value: app.t3.mcpUrl },
    });
    fireEvent.change(within(form).getByLabelText('Párovací kód'), {
      target: { value: PAIRING_CODE },
    });
  });
  click(within(form).getByRole('button', { name: 'Prihlásiť' }));
};

describe('the choice before the start', () => {
  const summaryOf = (dialog: HTMLElement): Promise<HTMLElement> =>
    within(dialog).findByRole('region', { name: 'Nové vlákno v T3 Code' });

  const openDialog = async (): Promise<HTMLElement> => {
    const menu = await openMailMenu('Obed v piatok?');
    click(within(menu).getByRole('menuitem', { name: ITEM }));
    return screen.findByRole('dialog', { name: 'Odovzdať agentovi' });
  };

  const rememberChoice = async (): Promise<void> => {
    const dialog = await launchFromMail();
    await start(dialog, 'Spustiť a zapamätať');
    await within(dialog).findByText(/Vlákno beží/);
    click(button(dialog, 'Zavrieť'));
  };

  it('is summed up and can be changed or cancelled', async () => {
    await app.show();
    await rememberChoice();
    const dialog = await openDialog();
    const summary = await summaryOf(dialog);

    const labels = within(summary)
      .getAllByRole('term')
      .map((term) => term.textContent);
    expect(labels).toEqual(['Projekt', 'Agent', 'Model', 'Kde', 'Čo spraviť']);
    expect(summary.textContent).toContain('Ukážkový projekt');
    expect(summary.textContent).toContain('Tento počítač');
    expect(within(dialog).queryByRole('combobox', { name: 'Projekt' })).toBeNull();

    click(within(summary).getByRole('button', { name: 'Zmeniť' }));
    expect(document.activeElement).toBe(within(dialog).getByRole('combobox', { name: 'Projekt' }));
    expect(within(dialog).queryByRole('region', { name: 'Nové vlákno v T3 Code' })).toBeNull();
    click(button(dialog, 'Zrušiť'));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(app.t3.threads).toHaveLength(1);
  });

  it('opens the fields by itself when a project is still missing', async () => {
    app.t3.state.local.projects.push(
      ...app.t3.state.local.projects.map((project) => ({ ...project, id: 'dalsi' })),
    );
    await app.show();
    const dialog = await openDialog();

    expect(await within(dialog).findByRole('combobox', { name: 'Projekt' })).toBeDefined();
    expect(within(dialog).queryByRole('button', { name: 'Zmeniť' })).toBeNull();
  });
});

describe('Odovzdať agentovi without a sign-in', () => {
  it('leads to the sign-in and continues with the same message', async () => {
    await app.harness.rendererBridge.invoke('local.launcher.signOut');
    app.t3.addPairingCode(PAIRING_CODE);
    await app.show();
    openGeneral();
    await chooseMenuItem(SLACK_TEXT, ITEM);
    const dialog = await screen.findByRole('dialog', { name: 'Odovzdať agentovi' });
    const form = await within(dialog).findByRole('form', { name: 'Prihlásenie do T3 Code' });
    expect(within(dialog).queryByRole('alert')).toBeNull();

    signInWith(form);

    const preview = await within(dialog).findByRole('region', { name: 'Text pre agenta' });
    expect(preview.textContent).toContain(SLACK_TEXT);
    expect(app.t3.threads).toHaveLength(0);
  });

  it('shows the form for an access T3 Code revoked and loads the lists again', async () => {
    app.t3.revokeTokens();
    await app.show();
    openGeneral();
    await chooseMenuItem(SLACK_TEXT, ITEM);
    const dialog = await screen.findByRole('dialog', { name: 'Odovzdať agentovi' });
    click(await within(dialog).findByRole('button', { name: 'Prihlásiť sa' }));

    const form = await within(dialog).findByRole('form', { name: 'Prihlásenie do T3 Code' });
    expect(within(form).getByLabelText<HTMLInputElement>('Adresa T3 servera').value).toBe(
      app.t3.mcpUrl,
    );
    app.t3.addPairingCode(PAIRING_CODE);
    signInWith(form);

    const ready = await readyDialog();
    expect(within(ready).queryByRole('alert')).toBeNull();
    expect(fieldOf(ready, 'Projekt')).toHaveProperty('disabled', false);
    expect(ready.textContent).toContain(SLACK_TEXT);
  });
});

describe('the shortcut that starts a thread', () => {
  const pressStart = (target: Element, init: KeyboardEventInit = {}): void => {
    act(() => {
      fireEvent.keyDown(target, { key: 'Enter', metaKey: true, ...init });
    });
  };

  it('works from the fields and the start button, never from other buttons or a held key', async () => {
    await app.show();
    const dialog = await launchFromMail();
    await waitFor(() => {
      expect(button(dialog, 'Spustiť').disabled).toBe(false);
    });
    pressStart(button(dialog, 'Zrušiť'));
    pressStart(button(dialog, 'Zavrieť'));
    pressStart(button(dialog, 'Spustiť'), { repeat: true });
    pressStart(fieldOf(dialog, 'Čo spraviť'), { repeat: true });
    expect(within(dialog).queryByText('Spúšťam…')).toBeNull();
    expect(app.t3.threads).toHaveLength(0);

    pressStart(fieldOf(dialog, 'Čo spraviť'));
    await within(dialog).findByText(/Vlákno beží/);
    expect(app.t3.threads).toHaveLength(1);
  });

  it('works right after the dialog opened, before any field has the focus', async () => {
    await app.show();
    const dialog = await launchFromMail();
    await waitFor(() => {
      expect(button(dialog, 'Spustiť').disabled).toBe(false);
    });
    pressStart(dialog, { repeat: true });
    expect(app.t3.threads).toHaveLength(0);

    pressStart(dialog);
    await within(dialog).findByText(/Vlákno beží/);
    expect(app.t3.threads).toHaveLength(1);
  });

  it('does not work from the button that changes the choice', async () => {
    const openOn = async (text: string): Promise<HTMLElement> => {
      await chooseMenuItem(text, ITEM);
      return screen.findByRole('dialog', { name: 'Odovzdať agentovi' });
    };
    await app.show();
    openGeneral();
    await openOn(SLACK_TEXT);
    const first = await readyDialog();
    choose(first, 'Projekt', 'Ukážkový projekt');
    await start(first, 'Spustiť a zapamätať');
    await within(first).findByText(/Vlákno beží/);
    click(button(first, 'Zavrieť'));

    const dialog = await openOn('Podrobnosti sú v tikete');
    const change = await within(dialog).findByRole('button', { name: 'Zmeniť' });
    await waitFor(() => {
      expect(button(dialog, 'Spustiť').disabled).toBe(false);
    });
    pressStart(change);
    expect(within(dialog).queryByText('Spúšťam…')).toBeNull();
    pressStart(button(dialog, 'Spustiť'));
    expect(within(dialog).getByText('Spúšťam…')).toBeDefined();
    await within(dialog).findByText(/Vlákno beží/);
    expect(app.t3.threads).toHaveLength(2);
  });
});
