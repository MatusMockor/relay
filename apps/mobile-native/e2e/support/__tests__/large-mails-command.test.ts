import { MIN_CONTENT_BYTES } from '../large-content';
import { LargeMailsCommandSchema } from '../large-mails-command';

describe('large mails command', () => {
  it('keeps the SMTP password exactly as given', () => {
    const command = LargeMailsCommandSchema.safeParse([
      'attachment',
      ' archiv@relay.test ',
      ' tajne heslo ',
      String(MIN_CONTENT_BYTES),
    ]);

    expect(command.success && command.data).toEqual([
      'attachment',
      'archiv@relay.test',
      ' tajne heslo ',
      MIN_CONTENT_BYTES,
    ]);
  });

  it('refuses an attachment below the smallest valid fixture size', () => {
    const command = LargeMailsCommandSchema.safeParse([
      'attachment',
      'archiv@relay.test',
      'heslo',
      String(MIN_CONTENT_BYTES - 1),
    ]);

    expect(command.success).toBe(false);
  });
});
