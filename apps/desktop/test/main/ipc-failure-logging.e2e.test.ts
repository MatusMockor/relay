import type { AccountId, Address } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { GreenMailAccount } from './support/greenmail';
import { type LocalRuntimeHarness, startLocalRuntime } from './support/local-runtime-harness';
import { imapAccountBody, seedImapAccount } from './support/seed-account';
import { createTempDir, type TempDir } from './support/temp-dir';

const unreachable: GreenMailAccount = {
  email: 'me@relay.test',
  password: 'secret-password',
  host: '127.0.0.1',
  imapPort: 1,
  smtpPort: 1,
  remove: () => Promise.resolve(),
};

describe('logging of failed IPC calls', () => {
  let dir: TempDir;
  let harness: LocalRuntimeHarness;

  beforeEach(async () => {
    dir = await createTempDir();
    harness = startLocalRuntime(dir);
  });

  afterEach(async () => {
    await harness.close();
    await dir.remove();
  });

  const failures = () =>
    harness.logs.records
      .filter(({ message }) => message.startsWith('IPC call failed'))
      .map(({ level, context }) => ({ level, context }));

  const send = (accountId: AccountId, to: Address[]) =>
    harness.bridge.invoke('local.send', {
      source: 'inline',
      draft: {
        accountId,
        to,
        cc: [],
        bcc: [],
        subject: 'Tajný predmet',
        body: 'Tajný obsah',
        inReplyToThreadId: null,
        inReplyToMessageId: null,
      },
    });

  it('warns about a failed send without logging what was being sent', async () => {
    const account = await seedImapAccount(harness.runtime, unreachable);

    const result = await send(account.id, [{ name: null, email: 'partner@relay.test' }]);

    expect(result.ok).toBe(false);
    expect(failures()).toEqual([
      {
        level: 'warn',
        context: {
          component: 'ipc',
          channel: 'local.send',
          code: 'provider_error',
          message: 'Sending failed: SMTP send failed: connect ECONNREFUSED 127.0.0.1:1',
        },
      },
    ]);
    const logged = JSON.stringify(harness.logs.records);
    expect(logged).not.toContain('Tajný');
    expect(logged).not.toContain('partner@relay.test');
    expect(logged).not.toContain(unreachable.password);
  });

  it('keeps a rejected send request at debug', async () => {
    const account = await seedImapAccount(harness.runtime, unreachable);

    const result = await send(account.id, []);

    expect(result.ok).toBe(false);
    expect(failures()).toMatchObject([
      { level: 'debug', context: { channel: 'local.send', code: 'validation_failed' } },
    ]);
  });

  it('keeps provider failures of other channels at debug', async () => {
    const result = await harness.bridge.invoke(
      'local.accounts.create',
      imapAccountBody(unreachable),
    );

    expect(result.ok).toBe(false);
    expect(failures()).toMatchObject([
      { level: 'debug', context: { channel: 'local.accounts.create', code: 'provider_error' } },
    ]);
  });
});
