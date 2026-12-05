import type {
  RawConnectOptions,
  RawSocketFactory,
  RawTlsOptions,
} from '../../src/sockets/raw-socket';

export interface RecordingRawSocketFactory extends RawSocketFactory {
  readonly connects: RawConnectOptions[];
  readonly upgrades: RawTlsOptions[];
  receivedBytes(): number;
}

const byteLengthOf = (value: unknown): number => {
  if (typeof value === 'string') {
    return Buffer.from(value, 'base64').byteLength;
  }
  return value instanceof Uint8Array ? value.byteLength : 0;
};

export const recordingRawSocketFactory = (inner: RawSocketFactory): RecordingRawSocketFactory => {
  const connects: RawConnectOptions[] = [];
  const upgrades: RawTlsOptions[] = [];
  let received = 0;
  return {
    connects,
    upgrades,
    receivedBytes: () => received,
    connect: (options, onConnect) => {
      connects.push(options);
      const raw = inner.connect(options, onConnect);
      raw.on('data', (value) => {
        received += byteLengthOf(value);
      });
      return {
        write: (base64) => {
          raw.write(base64);
        },
        holdReads: () => {
          raw.holdReads();
        },
        readNext: () => {
          raw.readNext();
        },
        releaseReads: () => {
          raw.releaseReads();
        },
        startTls: (tlsOptions, onPeerCertificateVerified) => {
          upgrades.push(tlsOptions);
          raw.startTls(tlsOptions, onPeerCertificateVerified);
        },
        end: () => {
          raw.end();
        },
        destroy: () => {
          raw.destroy();
        },
        on: (event, listener) => {
          raw.on(event, listener);
        },
      };
    },
  };
};
