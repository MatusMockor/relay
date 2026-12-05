const PLAINTEXT_READ_OUTSTANDING =
  'STARTTLS refused: a plaintext read is still outstanding, so only injected bytes could follow';
const MALFORMED_SOCKET_DATA = 'The native socket delivered data that is not a base64 string';

export class PlaintextReadOutstandingError extends Error {
  readonly code = 'EPROTO';

  constructor() {
    super(PLAINTEXT_READ_OUTSTANDING);
    this.name = 'PlaintextReadOutstandingError';
  }
}

export class MalformedSocketDataError extends Error {
  readonly code = 'EPROTO';

  constructor() {
    super(MALFORMED_SOCKET_DATA);
    this.name = 'MalformedSocketDataError';
  }
}
