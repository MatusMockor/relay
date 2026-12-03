import { Buffer } from '../shims/buffer';

type Encoding = 'utf-8' | 'latin1';

interface TextDecoderOptions {
  fatal?: boolean;
  ignoreBOM?: boolean;
}

const LABELS: Record<string, Encoding> = {
  'utf-8': 'utf-8',
  utf8: 'utf-8',
  'unicode-1-1-utf-8': 'utf-8',
  latin1: 'latin1',
  'iso-8859-1': 'latin1',
  'iso8859-1': 'latin1',
  l1: 'latin1',
};

const encodingOf = (label: string): Encoding => {
  const encoding = LABELS[label.trim().toLowerCase()];
  if (encoding === undefined) {
    throw new RangeError(`The "${label}" encoding is not supported`);
  }
  return encoding;
};

const viewOf = (bytes: ArrayBufferView, skip = 0): Buffer =>
  Buffer.from(bytes.buffer as ArrayBuffer, bytes.byteOffset + skip, bytes.byteLength - skip);

const bufferOf = (input?: ArrayBuffer | ArrayBufferView): Buffer => {
  if (input === undefined) {
    return Buffer.alloc(0);
  }
  if (input instanceof ArrayBuffer) {
    return Buffer.from(input);
  }
  return viewOf(input);
};

const hasBom = (bytes: Buffer): boolean =>
  bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;

export class RelayTextDecoder {
  readonly encoding: Encoding;
  readonly fatal: boolean;
  readonly ignoreBOM: boolean;

  constructor(label = 'utf-8', options: TextDecoderOptions = {}) {
    this.encoding = encodingOf(label);
    this.fatal = options.fatal === true;
    this.ignoreBOM = options.ignoreBOM === true;
  }

  decode(input?: ArrayBuffer | ArrayBufferView): string {
    const bytes = bufferOf(input);
    if (this.encoding === 'latin1') {
      return bytes.toString('latin1');
    }
    const body = !this.ignoreBOM && hasBom(bytes) ? viewOf(bytes, 3) : bytes;
    const text = body.toString('utf8');
    if (this.fatal && !Buffer.from(text, 'utf8').equals(body)) {
      throw new TypeError('The encoded data was not valid for encoding utf-8');
    }
    return text;
  }
}

export class RelayTextEncoder {
  readonly encoding = 'utf-8';

  encode(input = ''): Uint8Array {
    const bytes = Buffer.from(input, 'utf8');
    return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }
}
