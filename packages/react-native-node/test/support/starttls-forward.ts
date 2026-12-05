import net from 'node:net';

export interface ForwardTarget {
  readonly host: string;
  readonly port: number;
}

const CRLF = '\r\n';

export const forwardUpgraded = (
  secure: net.Socket,
  plain: net.Socket,
  target: ForwardTarget,
): void => {
  const upstream = net.connect(target.port, target.host);
  let greeting = Buffer.alloc(0);
  const dropGreeting = (chunk: Buffer): void => {
    greeting = Buffer.concat([greeting, chunk]);
    const end = greeting.indexOf(CRLF);
    if (end < 0) {
      return;
    }
    upstream.off('data', dropGreeting);
    const rest = greeting.subarray(end + CRLF.length);
    if (rest.length > 0) {
      secure.write(rest);
    }
    upstream.pipe(secure);
  };
  upstream.on('data', dropGreeting);
  upstream.on('error', () => {
    plain.destroy();
  });
  upstream.on('close', () => {
    plain.destroy();
  });
  plain.on('close', () => {
    upstream.destroy();
  });
  secure.pipe(upstream);
};
