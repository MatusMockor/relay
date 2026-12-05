import { createGreenMailMailbox } from '../../../test/support/greenmail-mailbox';
import { appendToFolder } from '../imap-append';

const RAW = 'From: a@relay.test\r\nTo: b@relay.test\r\nSubject: Test\r\n\r\nTelo';

describe('IMAP append for e2e seeding', () => {
  it('rejects when the server refuses the append', async () => {
    const mailbox = await createGreenMailMailbox();

    await expect(appendToFolder(mailbox, '#news', RAW)).rejects.toThrow(/IMAP refused/);

    await mailbox.remove();
  });

  it('appends to a folder it creates', async () => {
    const mailbox = await createGreenMailMailbox();

    await expect(appendToFolder(mailbox, 'Sent', RAW)).resolves.toBeUndefined();

    await mailbox.remove();
  });
});
