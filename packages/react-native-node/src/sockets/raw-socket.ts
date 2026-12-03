export interface RawTlsOptions {
  readonly servername: string;
  readonly pinnedCertificatePem?: string;
}

export type RawSocketEvent = 'data' | 'error' | 'close' | 'drain';

export type OnHandshakeDoneOrWritesQueuedBehindIt = () => void;

export interface RawSocket {
  write(data: Uint8Array): void;
  holdReads(): void;
  readNext(): void;
  releaseReads(): void;
  startTls(options: RawTlsOptions, onEncryptedWrites: OnHandshakeDoneOrWritesQueuedBehindIt): void;
  end(): void;
  destroy(): void;
  on(event: RawSocketEvent, listener: (value?: unknown) => void): void;
}

export interface RawConnectOptions {
  readonly host: string;
  readonly port: number;
  readonly tls?: RawTlsOptions;
}

export interface RawSocketFactory {
  connect(options: RawConnectOptions, onConnect: () => void): RawSocket;
}
