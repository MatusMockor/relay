import type {
  RawConnectOptions,
  RawSocketFactory,
  RawTlsOptions,
} from '../../src/sockets/raw-socket';

export interface RecordingRawSocketFactory extends RawSocketFactory {
  readonly connects: RawConnectOptions[];
  readonly upgrades: RawTlsOptions[];
}

export const recordingRawSocketFactory = (inner: RawSocketFactory): RecordingRawSocketFactory => {
  const connects: RawConnectOptions[] = [];
  const upgrades: RawTlsOptions[] = [];
  return {
    connects,
    upgrades,
    connect: (options, onConnect) => {
      connects.push(options);
      const raw = inner.connect(options, onConnect);
      return {
        write: (data) => {
          raw.write(data);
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
