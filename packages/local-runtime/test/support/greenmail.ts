import { randomBytes } from 'node:crypto';
import { testInfra } from '@relay/config/test-infra';
import { createTransport } from 'nodemailer';
import { expect } from 'vitest';

const { greenmail } = testInfra;

export interface GreenMailAccount {
  readonly email: string;
  readonly password: string;
  readonly host: string;
  readonly imapPort: number;
  readonly smtpPort: number;
  remove(): Promise<void>;
}

export const createGreenMailAccount = async (): Promise<GreenMailAccount> => {
  const email = `local-core-${randomBytes(6).toString('hex')}@relay.test`;
  const password = `pw-${randomBytes(6).toString('hex')}`;
  const response = await fetch(`${greenmail.apiUrl}/api/user`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, login: email, password }),
  });
  expect(response.status).toBe(200);
  return {
    email,
    password,
    host: greenmail.host,
    imapPort: greenmail.imapPort,
    smtpPort: greenmail.smtpPort,
    remove: async () => {
      await fetch(`${greenmail.apiUrl}/api/user/${encodeURIComponent(email)}`, {
        method: 'DELETE',
      });
    },
  };
};

export interface GreenMailFileAttachment {
  readonly filename: string;
  readonly content: string | Buffer;
  readonly cid?: string;
  readonly contentType?: string;
  readonly contentDisposition?: 'attachment' | 'inline';
  readonly contentTransferEncoding?: 'base64' | 'quoted-printable';
}

export interface GreenMailRawAttachment {
  readonly raw: string;
}

export type GreenMailAttachment = GreenMailFileAttachment | GreenMailRawAttachment;

export interface GreenMailMessage {
  readonly from: string;
  readonly subject: string;
  readonly text: string;
  readonly html?: string;
  readonly date?: Date;
  readonly headers?: Readonly<Record<string, string>>;
  readonly attachments?: readonly GreenMailAttachment[];
}

export const deliverMail = async (
  account: GreenMailAccount,
  mail: GreenMailMessage,
): Promise<void> => {
  const transport = createTransport({
    host: account.host,
    port: account.smtpPort,
    secure: false,
    auth: { user: account.email, pass: account.password },
  });
  await transport.sendMail({
    ...mail,
    headers: { ...mail.headers },
    attachments: [...(mail.attachments ?? [])],
    to: account.email,
  });
  transport.close();
};
