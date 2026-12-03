import type { RawMessage } from '@relay/engine';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SmtpMailSender } from '../../src';
import {
  openTcpConnection,
  type TcpConnectionRequest,
  type TcpOpener,
} from '../../src/smtp/tcp-connection';
import { passwordCredentials } from '../support/accounts';
import { collect } from '../support/collect';
import { greenmailSmtp } from '../support/greenmail';
import { buildOutgoing } from '../support/outgoing';
import {
  createProviderHarness,
  createTokenProvider,
  type ProviderHarness,
} from '../support/provider-harness';

describe('SmtpMailSender with a custom TCP opener', () => {
  let harness: ProviderHarness;

  beforeEach(async () => {
    harness = await createProviderHarness();
  });

  afterEach(async () => {
    await harness.dispose();
  });

  it('opens the SMTP socket through the supplied opener and delivers the mail', async () => {
    const requests: TcpConnectionRequest[] = [];
    const openTcp: TcpOpener = (request, observer) => {
      requests.push(request);
      openTcpConnection(request, observer);
    };
    const sender = new SmtpMailSender({
      tokens: createTokenProvider(),
      allowPlaintext: true,
      openTcp,
    });

    const sent = await sender.send(
      harness.account,
      passwordCredentials(harness.user),
      buildOutgoing(harness.user.email, { subject: 'Vlastný socket' }),
    );

    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ host: greenmailSmtp.host, port: greenmailSmtp.port });
    let fetched: RawMessage[] = [];
    await vi.waitFor(
      async () => {
        fetched = await collect(harness.provider.fetchSince('INBOX', null));
        expect(fetched).toHaveLength(1);
      },
      { timeout: 5_000, interval: 100 },
    );
    expect(new TextDecoder().decode(fetched[0]?.source)).toContain(sent.messageIdHeader);
  });
});
