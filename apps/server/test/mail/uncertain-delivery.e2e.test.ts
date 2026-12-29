import type { GreenMailUser } from '@relay/config/test-infra';
import {
  type LostReplySmtpOptions,
  type LostReplySmtpServer,
  startLostReplySmtpServer,
} from '@relay/mail-core/testing';
import { api } from '@relay/shared/api';
import type { DraftContent } from '@relay/shared/domain';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { registerUser } from '../support/auth-flow';
import { createGreenMailUser, deleteGreenMailUser, greenMailSettings } from '../support/greenmail';
import { startTestApp, type TestApp } from '../support/test-app';

describe('send failures over HTTP', () => {
  let app: TestApp;
  let owner: GreenMailUser;
  let token = '';
  let smtp: LostReplySmtpServer | null = null;

  beforeAll(async () => {
    owner = await createGreenMailUser('uncertain');
    app = await startTestApp();
    token = (await registerUser(app.api, `uncertain-${owner.email}`)).accessToken;
  });

  afterEach(async () => {
    await smtp?.close();
    smtp = null;
  });

  afterAll(async () => {
    await app.close();
    await deleteGreenMailUser(owner);
  });

  const messageThrough = async (options: LostReplySmtpOptions): Promise<DraftContent> => {
    smtp = await startLostReplySmtpServer(options);
    const settings = greenMailSettings(owner);
    const account = await app.api.ok(
      api.accounts.create,
      {
        body: {
          provider: 'imap',
          email: `${String(smtp.port)}-${owner.email}`,
          displayName: 'Work',
          settings: { ...settings, smtp: { ...settings.smtp, port: smtp.port } },
          password: owner.password,
        },
      },
      token,
    );
    return {
      accountId: account.id,
      to: [{ name: null, email: 'partner@relay.test' }],
      cc: [],
      bcc: [],
      subject: 'Zmluva',
      body: 'Posielam zmluvu.',
      inReplyToThreadId: null,
      inReplyToMessageId: null,
      attachments: [],
    };
  };

  it('marks a delivery whose confirmation was lost as uncertain', async () => {
    const draft = await messageThrough({});

    const inline = await app.api.fail(
      api.compose.send,
      { body: { source: 'inline', draft } },
      token,
    );
    const { id } = await app.api.ok(api.compose.createDraft, { body: draft }, token);
    const stored = await app.api.fail(
      api.compose.send,
      { body: { source: 'draft', draftId: id } },
      token,
    );

    expect(smtp?.accepted()).toBe(2);
    [inline, stored].forEach((failure) => {
      expect(failure).toMatchObject({
        status: 502,
        error: { code: 'provider_error', delivery: 'uncertain' },
      });
    });
  });

  it('does not mark a refused message', async () => {
    const draft = await messageThrough({ reject: 554 });

    const { status, error } = await app.api.fail(
      api.compose.send,
      { body: { source: 'inline', draft } },
      token,
    );

    expect(status).toBe(502);
    expect(error.message).toContain('554 Message rejected');
    expect(error).not.toHaveProperty('delivery');
  });
});
