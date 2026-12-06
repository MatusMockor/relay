import { z } from 'zod';
import { MIN_CONTENT_BYTES } from './large-content.ts';
import {
  deliverLargeAttachmentMail,
  deliverLargeMails,
  deliverPlainMails,
  deliverUnmatchedAttachmentMail,
  type MailUser,
} from './large-mails.ts';

const USAGE = [
  'Usage: tsx e2e/support/large-mails-cli.ts <kind> <user> <password> <bytes|count> [count]',
  '  attachment <user> <password> <bytes>          one mail with a PDF of <bytes>',
  '  unmatched <user> <password> <bytes>           one mail whose attachment opens from the source',
  '  mails <user> <password> <bytes> <count>       <count> mails, each with a PDF of <bytes>',
  '  plain <user> <password> <count>               <count> small mails without an attachment',
].join('\n');

const Text = z.string().trim().min(1);
const Bytes = z.coerce.number().int().min(MIN_CONTENT_BYTES);
const Count = z.coerce.number().int().min(1).max(10_000);

const CommandSchema = z.union([
  z.tuple([z.enum(['attachment', 'unmatched']), Text, Text, Bytes]),
  z.tuple([z.literal('mails'), Text, Text, Bytes, Count]),
  z.tuple([z.literal('plain'), Text, Text, Count]),
]);
type Command = z.infer<typeof CommandSchema>;

const run = (command: Command): Promise<void> => {
  const user: MailUser = { email: command[1], password: command[2] };
  if (command[0] === 'mails') {
    return deliverLargeMails(user, command[4], command[3]);
  }
  if (command[0] === 'plain') {
    return deliverPlainMails(user, command[3]);
  }
  if (command[0] === 'unmatched') {
    return deliverUnmatchedAttachmentMail(user, command[3]);
  }
  return deliverLargeAttachmentMail(user, command[3]);
};

const main = async (): Promise<number> => {
  const command = CommandSchema.safeParse(process.argv.slice(2));
  if (!command.success) {
    console.error(USAGE);
    return 2;
  }
  try {
    await run(command.data);
    console.log(`[large-mails] delivered ${command.data[0]} to ${command.data[1]}`);
    return 0;
  } catch (error) {
    console.error(`[large-mails] ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
};

process.exitCode = await main();
