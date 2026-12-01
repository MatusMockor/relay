import { once } from 'node:events';
import { createServer, type Socket } from 'node:net';
import { expect } from 'vitest';

export interface RejectingSmtpServer {
  readonly port: number;
  close(): Promise<void>;
}

const replyTo = (line: string): string => {
  if (line.startsWith('EHLO')) {
    return '250-localhost\r\n250 AUTH LOGIN PLAIN';
  }
  if (line.startsWith('AUTH')) {
    return line.startsWith('AUTH LOGIN') ? '334 VXNlcm5hbWU6' : '235 OK';
  }
  if (line.startsWith('MAIL FROM')) {
    return '250 OK';
  }
  if (line.startsWith('RCPT TO')) {
    return `550 5.1.1 ${line.slice('RCPT TO:'.length)} does not exist`;
  }
  if (line.startsWith('QUIT')) {
    return '221 Bye';
  }
  return '250 OK';
};

const serve = (socket: Socket): void => {
  let credentials = 0;
  let buffered = '';
  socket.on('error', () => undefined);
  socket.write('220 localhost ESMTP\r\n');
  socket.on('data', (chunk) => {
    buffered += chunk.toString('utf8');
    const lines = buffered.split('\r\n');
    buffered = lines.pop() ?? '';
    lines.forEach((line) => {
      if (credentials > 0) {
        credentials -= 1;
        socket.write(credentials === 1 ? '334 UGFzc3dvcmQ6\r\n' : '235 OK\r\n');
        return;
      }
      credentials = line.startsWith('AUTH LOGIN') ? 2 : 0;
      socket.write(`${replyTo(line)}\r\n`);
    });
  });
};

export const startRejectingSmtpServer = async (): Promise<RejectingSmtpServer> => {
  const sockets = new Set<Socket>();
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    serve(socket);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  expect(address).toMatchObject({ port: expect.any(Number) as number });
  return {
    port: typeof address === 'object' && address !== null ? address.port : 0,
    close: async () => {
      sockets.forEach((socket) => socket.destroy());
      server.close();
      await once(server, 'close');
    },
  };
};
