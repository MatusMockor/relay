import type { ElectronApplication } from 'playwright';
import { eventually } from '../greenmail/eventually';
import type { GuardedGlobal, GuardNotice } from './guard-contract';

export type ShownNotice = Pick<GuardNotice, 'title' | 'body'>;

export class GuardClient {
  constructor(private readonly electron: ElectronApplication) {}

  opened(): Promise<string[]> {
    return this.electron.evaluate(() => [...(globalThis as GuardedGlobal).relayQa.opened]);
  }

  blocked(): Promise<string[]> {
    return this.electron.evaluate(() => [...(globalThis as GuardedGlobal).relayQa.blocked]);
  }

  discordRequests(): Promise<string[]> {
    return this.electron.evaluate(() => [...(globalThis as GuardedGlobal).relayQa.discordRequests]);
  }

  notices(): Promise<readonly ShownNotice[]> {
    return this.electron.evaluate(() =>
      (globalThis as GuardedGlobal).relayQa.notices.map(({ title, body }) => ({ title, body })),
    );
  }

  async clickLastNotice(): Promise<void> {
    await this.electron.evaluate(() => {
      (globalThis as GuardedGlobal).relayQa.notices.at(-1)?.click();
    });
  }

  async setDiscordOnline(online: boolean): Promise<void> {
    await this.electron.evaluate((_electron, value) => {
      (globalThis as GuardedGlobal).relayQa.discordOnline = value;
    }, online);
  }

  async setMenusShown(shown: boolean): Promise<void> {
    await this.electron.evaluate((_electron, value) => {
      (globalThis as GuardedGlobal).relayQa.showMenus = value;
    }, shown);
  }

  menuLabels(): Promise<readonly string[]> {
    return eventually(
      () =>
        this.electron.evaluate(() => [
          ...((globalThis as GuardedGlobal).relayQa.menu?.labels ?? []),
        ]),
      (labels) => labels.length > 0,
    );
  }

  async chooseFromMenu(label: string): Promise<boolean> {
    await this.menuLabels();
    return this.electron.evaluate(
      (_electron, value) => (globalThis as GuardedGlobal).relayQa.menu?.choose(value) ?? false,
      label,
    );
  }

  async dismissMenu(): Promise<void> {
    await this.electron.evaluate(() => {
      (globalThis as GuardedGlobal).relayQa.menu?.dismiss();
    });
  }
}
