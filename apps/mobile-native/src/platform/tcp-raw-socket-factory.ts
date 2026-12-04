import type {
  OnHandshakeDoneOrWritesQueuedBehindIt,
  RawConnectOptions,
  RawSocket,
  RawSocketEvent,
  RawSocketFactory,
  RawTlsOptions,
} from '@relay/react-native-node/sockets';
import { NativeModules } from 'react-native';
import TcpSocket from 'react-native-tcp-socket';
import { z } from 'zod';

interface TcpNativeReadControl {
  pause(id: number): void;
  resume(id: number): void;
  startTLS(id: number, options: { ca?: string }): void;
}

interface TcpEventSocket {
  on(event: string, listener: (value?: unknown) => void): unknown;
  write(data: Uint8Array): unknown;
  end(): unknown;
  destroy(): unknown;
}

const nativeFunction = z.custom<(...args: never[]) => unknown>(
  (value) => typeof value === 'function',
);

const TcpNativeReadControlSchema = z.object({
  pause: nativeFunction,
  resume: nativeFunction,
  startTLS: nativeFunction,
});

const SocketIdSchema = z.object({ _id: z.number().int() });

const readNativeControl = (): TcpNativeReadControl => {
  const parsed = TcpNativeReadControlSchema.safeParse(Reflect.get(NativeModules, 'TcpSockets'));
  if (!parsed.success) {
    throw new TypeError('The react-native-tcp-socket native module is not available');
  }
  const native = parsed.data;
  return {
    pause: (id) => {
      Reflect.apply(native.pause, native, [id]);
    },
    resume: (id) => {
      Reflect.apply(native.resume, native, [id]);
    },
    startTLS: (id, options) => {
      Reflect.apply(native.startTLS, native, [id, options]);
    },
  };
};

const caOf = (pin: string | undefined): { ca?: string } => (pin === undefined ? {} : { ca: pin });

const writesAlreadyQueueBehindTheTlsHandshake = (
  onEncryptedWrites: OnHandshakeDoneOrWritesQueuedBehindIt,
): void => {
  onEncryptedWrites();
};

class TcpRawSocket implements RawSocket {
  private nativePaused = false;
  private readOutstanding = true;
  private flowWanted = true;

  constructor(
    private readonly socket: TcpEventSocket,
    private readonly native: TcpNativeReadControl,
    private readonly id: number,
  ) {
    socket.on('data', () => {
      this.nativeReadCompleted();
    });
  }

  write(data: Uint8Array): void {
    this.socket.write(data);
  }

  holdReads(): void {
    this.flowWanted = false;
    if (this.nativePaused) {
      return;
    }
    this.native.pause(this.id);
    this.nativePaused = true;
  }

  readNext(): void {
    if (this.readOutstanding) {
      return;
    }
    this.native.resume(this.id);
    this.native.pause(this.id);
    this.nativePaused = true;
    this.readOutstanding = true;
  }

  releaseReads(): void {
    this.flowWanted = true;
    this.resumeWhenNoReadOutstanding();
  }

  startTls(options: RawTlsOptions, onEncryptedWrites: OnHandshakeDoneOrWritesQueuedBehindIt): void {
    this.native.startTLS(this.id, caOf(options.pinnedCertificatePem));
    writesAlreadyQueueBehindTheTlsHandshake(onEncryptedWrites);
  }

  end(): void {
    this.socket.end();
  }

  destroy(): void {
    this.socket.destroy();
  }

  on(event: RawSocketEvent, listener: (value?: unknown) => void): void {
    this.socket.on(event, listener);
  }

  private nativeReadCompleted(): void {
    this.readOutstanding = !this.nativePaused;
    if (this.flowWanted) {
      this.resumeWhenNoReadOutstanding();
    }
  }

  private resumeWhenNoReadOutstanding(): void {
    if (!this.nativePaused || this.readOutstanding) {
      return;
    }
    this.native.resume(this.id);
    this.nativePaused = false;
    this.readOutstanding = true;
  }
}

export class TcpRawSocketFactory implements RawSocketFactory {
  connect({ host, port, tls }: RawConnectOptions, onConnect: () => void): RawSocket {
    const native = readNativeControl();
    const socket: TcpEventSocket =
      tls === undefined
        ? TcpSocket.createConnection({ host, port }, onConnect)
        : TcpSocket.connectTLS({ host, port, ...caOf(tls.pinnedCertificatePem) }, onConnect);
    const { _id: id } = SocketIdSchema.parse(socket);
    return new TcpRawSocket(socket, native, id);
  }
}
