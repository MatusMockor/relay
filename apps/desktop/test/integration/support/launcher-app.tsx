import { FakeT3Server } from '@relay/agent-launch/testing';
import { createDemoChatClient, createDemoMailClient } from '@relay/client/demo';
import type { ChatClient, MailClient } from '@relay/client';
import { DEFAULT_DEVICE_SETTINGS, type RelayBridge } from '@relay/shared';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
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
          features: { ...DEFAULT_DEVICE_SETTINGS.features, chat: true, launcher },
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

export const choose = (dialog: HTMLElement, label: string, option: string): void => {
  const select = within(dialog).getByRole<HTMLSelectElement>('combobox', { name: label });
  const value = within(select).getByRole<HTMLOptionElement>('option', { name: option }).value;
  act(() => {
    fireEvent.change(select, { target: { value } });
  });
};

export const chosen = (dialog: HTMLElement, label: string): string | undefined =>
  within(dialog).getByRole<HTMLSelectElement>('combobox', { name: label }).selectedOptions[0]
    ?.textContent;

export const openMailMenu = async (subject: string): Promise<HTMLElement> => {
  const rows = within(screen.getByRole('listbox', { name: 'Konverzácie' })).getAllByRole('option');
  const row = rows.find((item) => item.textContent.includes(subject)) ?? document.body;
  act(() => {
    fireEvent.contextMenu(row, { clientX: 120, clientY: 200 });
  });
  return screen.findByRole('menu', { name: 'Kontextové menu' });
};

export const readyDialog = async (): Promise<HTMLElement> => {
  const dialog = await screen.findByRole('dialog', { name: 'Skontrolovať v kóde' });
  await within(dialog).findByRole('region', { name: 'Text pre agenta' });
  await within(dialog).findByRole('option', { name: 'Iba skontrolovať' });
  return dialog;
};

export const launchFromMail = async (subject = 'Obed v piatok?'): Promise<HTMLElement> => {
  const menu = await openMailMenu(subject);
  click(within(menu).getByRole('menuitem', { name: 'Skontrolovať v kóde…' }));
  return readyDialog();
};
