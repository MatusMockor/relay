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
  click,
  type LauncherFixture,
  launchFromMail,
  openMailMenu,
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

    act(() => {
      fireEvent.change(within(form).getByLabelText('Adresa T3 servera'), {
        target: { value: app.t3.mcpUrl },
      });
      fireEvent.change(within(form).getByLabelText('Párovací kód'), {
        target: { value: PAIRING_CODE },
      });
    });
    click(within(form).getByRole('button', { name: 'Prihlásiť' }));

    const preview = await within(dialog).findByRole('region', { name: 'Text pre agenta' });
    expect(preview.textContent).toContain(SLACK_TEXT);
    expect(app.t3.threads).toHaveLength(0);
  });
});
