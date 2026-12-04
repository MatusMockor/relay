import { connectArguments, isIP, relayConnectOptions, Socket } from './net-shim';
import { RelaySocket } from './relay-socket';

const CIPHER = { name: 'TLS', standardName: 'TLS', version: 'TLSv1.2' };
const UNSUPPORTED_IDENTITY_CHECK =
  'A custom checkServerIdentity cannot be honoured; the native TLS stack verifies the host';

export class TLSSocket extends RelaySocket {
  override encrypted = true;
  private upgrading = false;

  getCipher(): typeof CIPHER {
    return CIPHER;
  }

  getPeerCertificate(): object {
    return {};
  }

  getProtocol(): string {
    return CIPHER.version;
  }

  connectTls(options: object, listener: (() => void) | undefined): this {
    if (listener !== undefined) {
      this.once('secureConnect', listener);
    }
    if (typeof Reflect.get(options, 'checkServerIdentity') === 'function') {
      return this.failSoon('ERR_TLS_CERT_ALTNAME_INVALID', UNSUPPORTED_IDENTITY_CHECK);
    }
    const socket: unknown = Reflect.get(options, 'socket');
    if (socket === undefined || socket === null) {
      return this.open(relayConnectOptions(options), true);
    }
    if (!(socket instanceof RelaySocket)) {
      return this.failSoon('EPROTO', 'Only relay sockets can be upgraded to TLS');
    }
    const target = relayConnectOptions(options, socket.remoteAddress);
    this.upgrading = true;
    socket.upgradeTo(this, target.servername ?? target.host);
    return this;
  }

  protected override onConnected(authorized: boolean): void {
    if (this.upgrading) {
      return;
    }
    this.authorized = authorized;
    super.onConnected(authorized);
    this.emit('secureConnect');
  }

  protected override onSecured(): void {
    super.onSecured();
    this.upgrading = false;
    this.authorized = true;
    this.emit('secureConnect');
  }
}

export const connect = (...args: unknown[]): TLSSocket => {
  const { options, listener } = connectArguments(args);
  return new TLSSocket().connectTls(options, listener);
};

export const createSecureContext = (options: object = {}): object => options;

export const DEFAULT_MIN_VERSION = 'TLSv1.2';
export const DEFAULT_MAX_VERSION = 'TLSv1.3';

export { isIP, Socket };

export default {
  TLSSocket,
  Socket,
  connect,
  createSecureContext,
  isIP,
  DEFAULT_MIN_VERSION,
  DEFAULT_MAX_VERSION,
};
