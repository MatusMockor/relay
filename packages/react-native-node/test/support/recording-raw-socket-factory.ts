import type {
  RawConnectOptions,
  RawSocketFactory,
  RawTlsOptions,
} from '../../src/sockets/raw-socket';

export interface RecordingRawSocketFactory extends RawSocketFactory {
  readonly connects: RawConnectOptions[];
  readonly upgrades: RawTlsOptions[];
  receivedBytes(): number;
  postedBytes(): number;
  postedText(): string;
  acknowledgedBytes(): number;
  peakUnacknowledgedBytes(): number;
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
  const bytes = { received: 0, posted: 0, acknowledged: 0, peak: 0 };
  const posted: Buffer[] = [];
  return {
    connects,
    upgrades,
    receivedBytes: () => bytes.received,
    postedBytes: () => bytes.posted,
    postedText: () => Buffer.concat(posted).toString('utf8'),
    acknowledgedBytes: () => bytes.acknowledged,
    peakUnacknowledgedBytes: () => bytes.peak,
    connect: (options, onConnect) => {
      connects.push(options);
      const raw = inner.connect(options, onConnect);
      raw.on('data', (value) => {
        bytes.received += byteLengthOf(value);
      });
      return {
        write: (base64, onWritten) => {
          const length = byteLengthOf(base64);
          bytes.posted += length;
          posted.push(Buffer.from(base64, 'base64'));
          raw.write(base64, (error) => {
            bytes.peak = Math.max(bytes.peak, bytes.posted - bytes.acknowledged);
            if (error === undefined) {
              bytes.acknowledged += length;
            }
            onWritten(error);
          });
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
