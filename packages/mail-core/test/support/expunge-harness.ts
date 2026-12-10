import type { GreenMailUser } from '@relay/config/test-infra';
import { ImapFlow } from 'imapflow';
import { expect } from 'vitest';
import { ImapMailProvider } from '../../src';
import { type CommandFault, tapCommands } from './command-tap';
import { createGreenMailUser, deleteGreenMailUser, greenmailImap } from './greenmail';
import { rawMail } from './raw-mail';
import { RecordingClientFactory } from './recording-client-factory';

export interface InboxRow {
  readonly uid: number;
  readonly deleted: boolean;
}

export interface ProviderSetup {
  readonly hidden?: readonly string[];
  readonly fault?: CommandFault;
  readonly prepare?: (client: ImapFlow) => void;
}

export class ExpungeHarness {
  readonly commands: string[] = [];
  private readonly providers: ImapMailProvider[] = [];

  private constructor(
    readonly user: GreenMailUser,
    readonly admin: ImapFlow,
  ) {}

  static async create(): Promise<ExpungeHarness> {
    const user = await createGreenMailUser();
    const admin = new ImapFlow({
      ...greenmailImap,
      auth: { user: user.login, pass: user.password },
      logger: false,
    });
    await admin.connect();
    return new ExpungeHarness(user, admin);
  }

  provider(setup: ProviderSetup = {}): ImapMailProvider {
    const factory = new RecordingClientFactory(this.user, setup.hidden ?? [], (client) => {
      setup.prepare?.(client);
      tapCommands(client, this.commands, setup.fault);
    });
    const provider = new ImapMailProvider(factory);
    this.providers.push(provider);
    return provider;
  }

  async deliver(messageId: string, flags: readonly string[] = []): Promise<number> {
    const source = rawMail({ to: this.user.email, subject: messageId, messageId });
    const appended = await this.admin.append('INBOX', Buffer.from(source), [...flags]);
    expect(appended).not.toBe(false);
    return appended === false ? 0 : (appended.uid ?? 0);
  }

  async uidValidity(): Promise<number> {
    const status = await this.admin.status('INBOX', { uidValidity: true });
    return Number(status.uidValidity ?? 0n);
  }

  async inbox(): Promise<InboxRow[]> {
    await this.admin.mailboxOpen('INBOX');
    const rows = await this.admin.fetchAll('1:*', { uid: true, flags: true }, { uid: true });
    return rows
      .map((row) => ({ uid: row.uid, deleted: row.flags?.has('\\Deleted') ?? false }))
      .sort((left, right) => left.uid - right.uid);
  }

  sent(command: string): number {
    return this.commands.filter((sent) => sent === command).length;
  }

  async dispose(): Promise<void> {
    await Promise.all(this.providers.splice(0).map((provider) => provider.close()));
    await this.admin.logout().catch(() => undefined);
    await deleteGreenMailUser(this.user);
  }
}
