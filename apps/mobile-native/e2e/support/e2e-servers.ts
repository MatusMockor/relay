import { randomBytes } from 'node:crypto';
import { startStartTlsServer } from '@relay/react-native-node/testing';
import { startImapPasswordGate } from '../../test/support/imap-password-gate.ts';
import type { GreenMailUser } from './greenmail-user.ts';
import { LOOPBACK_WEB_PORT, startLoopbackWeb } from './loopback-web.ts';

const STARTTLS_SMTP_PORT = 3587;
export const PASSWORD_GATE_PORT = 3994;

export interface E2ePorts {
  readonly smtp: number;
  readonly gate: number;
  readonly web: number;
}

const E2E_PORTS: E2ePorts = {
  smtp: STARTTLS_SMTP_PORT,
  gate: PASSWORD_GATE_PORT,
  web: LOOPBACK_WEB_PORT,
};

export interface E2eServers {
  readonly webUrl: string;
  readonly newPassword: string;
  close(): Promise<void>;
}

type Close = () => Promise<void>;

const closeAll = async (closers: readonly Close[]): Promise<void> => {
  for (const close of [...closers].reverse()) {
    await close();
  }
};

const startAll = async (
  user: GreenMailUser,
  ports: E2ePorts,
  closers: Close[],
): Promise<E2eServers> => {
  const smtp = await startStartTlsServer({ protocol: 'smtp', port: ports.smtp });
  closers.push(() => smtp.close());
  const gate = await startImapPasswordGate(user.password, ports.gate);
  closers.push(() => gate.close());
  const newPassword = `pw-${randomBytes(6).toString('hex')}`;
  const web = await startLoopbackWeb(
    {
      'gate/rotate': () => {
        gate.accept(newPassword);
        gate.disconnect();
        return Promise.resolve();
      },
    },
    ports.web,
  );
  closers.push(() => web.close());
  return { webUrl: web.url, newPassword, close: () => closeAll(closers) };
};

export const startE2eServers = async (
  user: GreenMailUser,
  ports: E2ePorts = E2E_PORTS,
): Promise<E2eServers> => {
  const closers: Close[] = [];
  try {
    return await startAll(user, ports, closers);
  } catch (error) {
    await closeAll(closers);
    throw error;
  }
};
