export interface RawTlsOptions {
  readonly servername: string;
  readonly pinnedCertificatePem?: string;
}

export type RawSocketEvent = 'data' | 'error' | 'close';

export type OnWritten = (error?: Error) => void;

export type OnPeerCertificateVerified = () => void;

export interface RawSocket {
  write(base64: string, onWritten: OnWritten): void;
  holdReads(): void;
  readNext(): void;
  releaseReads(): void;
  startTls(options: RawTlsOptions, onPeerCertificateVerified: OnPeerCertificateVerified): void;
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
