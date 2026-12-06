import { z } from 'zod';
import { callGreenMail, type GreenMailReply } from '../../test/support/greenmail-api.ts';

export type ReceivedMails =
  | { readonly ok: true; readonly count: number; readonly lastSubject: string | null }
  | { readonly ok: false; readonly error: string };

const InboxSchema = z.array(z.object({ subject: z.string() }));

const failure = (error: string): ReceivedMails => ({ ok: false, error });

const jsonOf = (body: string): unknown => {
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
};

const receivedIn = (email: string, reply: GreenMailReply): ReceivedMails => {
  if (reply.status !== 200) {
    return failure(`GreenMail did not list the inbox of ${email}: HTTP ${String(reply.status)}`);
  }
  const inbox = InboxSchema.safeParse(jsonOf(reply.body));
  if (!inbox.success) {
    return failure(`GreenMail answered an unexpected inbox listing for ${email}`);
  }
  return { ok: true, count: inbox.data.length, lastSubject: inbox.data.at(-1)?.subject ?? null };
};

export const receivedMails = async (email: string): Promise<ReceivedMails> => {
  const path = `/api/user/${encodeURIComponent(email)}/messages/INBOX/`;
  const reply = await callGreenMail('GET', path).catch((error: unknown) =>
    failure(`GreenMail could not be reached: ${String(error)}`),
  );
  if ('ok' in reply) {
    return reply;
  }
  return receivedIn(email, reply);
};
