import { createGreenMailMailbox } from '../greenmail-mailbox';

describe('GreenMail test mailbox', () => {
  it('treats a mailbox that is already gone as removed', async () => {
    const mailbox = await createGreenMailMailbox();

    await mailbox.remove();

    await expect(mailbox.remove()).resolves.toBeUndefined();
  });
});
