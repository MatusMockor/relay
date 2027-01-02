import { FakeT3Server } from '@relay/agent-launch/testing';
import { createDemoChatClient, createDemoMailClient } from '@relay/client/demo';
import type { ChatClient, MailClient } from '@relay/client';
import type { RelayBridge } from '@relay/shared';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect } from 'vitest';
import { App } from '../../../src/renderer/src/App';
import { openContextMenu } from '../../../src/renderer/src/features/context-menu/context-menu-store';
import { createBrowserPlatform } from '../../../src/renderer/src/platform/BrowserPlatform';
import type { Platform } from '../../../src/renderer/src/platform/Platform';
import { useSessionStore } from '../../../src/renderer/src/session/session-store';
import { SessionController } from '../../../src/renderer/src/session/SessionController';
import { MESSENGER_NOW } from '../../../src/renderer/test/support/messenger';
import { storageWith, testQueryClient } from '../../../src/renderer/test/support/render-app';
import { LauncherHarness } from '../../main/support/launcher-harness';
import { createTempDir } from '../../main/support/temp-dir';

export interface LauncherAppOptions {
  readonly launcher?: boolean;
  readonly mail?: MailClient;
  readonly chat?: ChatClient;
  readonly bridge?: (bridge: RelayBridge) => RelayBridge;
}

export interface LauncherFixture {
  readonly t3: FakeT3Server;
  readonly harness: LauncherHarness;
  readonly opened: string[];
  show(options?: LauncherAppOptions): Promise<void>;
  close(): Promise<void>;
}

const unchanged = (bridge: RelayBridge): RelayBridge => bridge;

export const startLauncherFixture = async (): Promise<LauncherFixture> => {
  const dir = await createTempDir();
  const t3 = await FakeT3Server.start();
  const harness = new LauncherHarness(dir, t3);
  await harness.enable();
  const opened: string[] = [];
  return {
    t3,
    harness,
    opened,
    show: async ({
      launcher = true,
      mail = createDemoMailClient({ aiStepMs: 0 }),
      chat = createDemoChatClient({ now: () => MESSENGER_NOW }),
      bridge = unchanged,
    } = {}) => {
      const browser = createBrowserPlatform(
        storageWith({
          mode: 'local',
          hiddenSources: launcher ? [] : ['t3'],
        }),
        openContextMenu,
      );
      const session = new SessionController(browser, useSessionStore, {
        demo: () => mail,
        demoChat: () => chat,
      });
      const platform: Platform = {
        ...browser,
        bridge: bridge(harness.rendererBridge),
        openExternal: (url) => {
          opened.push(url);
        },
      };
      render(<App platform={platform} session={session} createQueryClient={testQueryClient} />);
      await screen.findByRole('listbox', { name: 'Konverzácie' });
    },
    close: async () => {
      await t3.stop();
      await dir.remove();
    },
  };
};

export const click = (element: Element): void => {
  act(() => {
    fireEvent.click(element);
  });
};

export const press = (element: Element, key: string, init: KeyboardEventInit = {}): void => {
  act(() => {
    fireEvent.keyDown(element, { key, ...init });
    fireEvent.keyUp(element, { key, ...init });
  });
};

export const button = (dialog: HTMLElement, name: string): HTMLButtonElement =>
  within(dialog).getByRole<HTMLButtonElement>('button', { name });

export const start = async (dialog: HTMLElement, name = 'Spustiť'): Promise<void> => {
  await waitFor(() => {
    expect(button(dialog, name).disabled).toBe(false);
  });
  click(button(dialog, name));
};

export const fieldOf = (dialog: HTMLElement, label: string): HTMLElement =>
  within(dialog).getByRole('combobox', { name: label });

export const openList = (dialog: HTMLElement, label: string, query = ''): HTMLElement => {
  const field = fieldOf(dialog, label);
  act(() => {
    field.focus();
    fireEvent.click(field);
  });
  if (query !== '') {
    act(() => {
      fireEvent.change(field, { target: { value: query } });
    });
  }
  return within(dialog).getByRole('dialog', { name: `Možnosti: ${label}` });
};

export const optionsOf = (dialog: HTMLElement, label: string): (string | null)[] => {
  const field = fieldOf(dialog, label);
  if (field instanceof HTMLSelectElement) {
    return [...field.options].map((option) => option.textContent);
  }
  const labels = [...openList(dialog, label).querySelectorAll('.lch-opt')];
  press(field, 'Escape');
  return labels.map((option) => option.textContent);
};

export const choose = (dialog: HTMLElement, label: string, option: string): void => {
  const field = fieldOf(dialog, label);
  if (field instanceof HTMLInputElement) {
    click(within(openList(dialog, label)).getByText(option, { selector: '.lch-opt' }));
    return;
  }
  const { value } = within(field).getByRole<HTMLOptionElement>('option', { name: option });
  act(() => {
    fireEvent.change(field, { target: { value } });
  });
};

export const chosen = (dialog: HTMLElement, label: string): string | null | undefined => {
  const field = fieldOf(dialog, label);
  if (field instanceof HTMLSelectElement) {
    return field.selectedOptions[0]?.textContent;
  }
  return field.getAttribute('value') || field.getAttribute('placeholder');
};

export const openMailMenu = async (subject: string): Promise<HTMLElement> => {
  const rows = within(screen.getByRole('listbox', { name: 'Konverzácie' })).getAllByRole('option');
  const row = rows.find((item) => item.textContent.includes(subject)) ?? document.body;
  act(() => {
    fireEvent.contextMenu(row, { clientX: 120, clientY: 200 });
  });
  return screen.findByRole('menu', { name: 'Kontextové menu' });
};

const openFields = async (dialog: HTMLElement): Promise<void> => {
  const ready = await waitFor(() => {
    const found =
      within(dialog).queryByRole('button', { name: 'Zmeniť' }) ??
      within(dialog).queryByRole('option', { name: 'Iba skontrolovať' });
    expect(found).not.toBeNull();
    return found;
  });
  if (ready instanceof HTMLButtonElement) {
    click(ready);
  }
};

export const readyDialog = async (): Promise<HTMLElement> => {
  const dialog = await screen.findByRole('dialog', { name: 'Odovzdať agentovi' });
  await within(dialog).findByRole('region', { name: 'Text pre agenta' });
  await openFields(dialog);
  return dialog;
};

export const openFromMail = async (subject = 'Obed v piatok?'): Promise<HTMLElement> => {
  const menu = await openMailMenu(subject);
  click(within(menu).getByRole('menuitem', { name: 'Odovzdať agentovi…' }));
  return readyDialog();
};

export const launchFromMail = async (subject?: string): Promise<HTMLElement> => {
  const dialog = await openFromMail(subject);
  if (chosen(dialog, 'Projekt') === 'Vyber projekt') {
    choose(dialog, 'Projekt', 'Ukážkový projekt');
  }
  return dialog;
};
