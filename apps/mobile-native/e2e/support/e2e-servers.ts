import { randomBytes } from 'node:crypto';
import { startStartTlsServer } from '@relay/react-native-node/testing';
import { startImapPasswordGate } from '../../test/support/imap-password-gate.ts';
import type { GreenMailUser } from './greenmail-user.ts';
import { startLoopbackWeb } from './loopback-web.ts';

const STARTTLS_SMTP_PORT = 3587;
export const PASSWORD_GATE_PORT = 3994;

export interface E2eServers {
  readonly webUrl: string;
  readonly newPassword: string;
  close(): Promise<void>;
}

export const startE2eServers = async (user: GreenMailUser): Promise<E2eServers> => {
  const smtp = await startStartTlsServer({ protocol: 'smtp', port: STARTTLS_SMTP_PORT });
  const gate = await startImapPasswordGate(user.password, PASSWORD_GATE_PORT);
  const newPassword = `pw-${randomBytes(6).toString('hex')}`;
  const web = await startLoopbackWeb({
    'gate/rotate': () => {
      gate.accept(newPassword);
      gate.disconnect();
      return Promise.resolve();
    },
  });
  return {
    webUrl: web.url,
    newPassword,
    close: async () => {
      await web.close();
      await gate.close();
      await smtp.close();
    },
  };
};
