import { z } from 'zod';
import { callGreenMail } from '../../test/support/greenmail-api.ts';

export interface ReceivedMails {
  readonly count: number;
  readonly lastSubject: string | null;
}

const InboxSchema = z.array(z.object({ subject: z.string() }));

export const receivedMails = async (email: string): Promise<ReceivedMails> => {
  const reply = await callGreenMail(
    'GET',
    `/api/user/${encodeURIComponent(email)}/messages/INBOX/`,
  );
  if (reply.status !== 200) {
    throw new Error(`GreenMail did not list the inbox of ${email}: HTTP ${String(reply.status)}`);
  }
  const messages = InboxSchema.parse(JSON.parse(reply.body));
  return { count: messages.length, lastSubject: messages.at(-1)?.subject ?? null };
};
