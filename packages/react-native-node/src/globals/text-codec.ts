import { Buffer } from '../shims/buffer';
import { Utf8StreamDecoder } from './utf8-stream-decoder';

type Encoding = 'utf-8' | 'latin1';

interface TextDecoderOptions {
  fatal?: boolean;
  ignoreBOM?: boolean;
}

interface TextDecodeOptions {
  stream?: boolean;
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

const viewOf = (bytes: ArrayBufferView): Buffer =>
  Buffer.from(bytes.buffer as ArrayBuffer, bytes.byteOffset, bytes.byteLength);

const bufferOf = (input?: ArrayBuffer | ArrayBufferView): Buffer => {
  if (input === undefined) {
    return Buffer.alloc(0);
  }
  if (input instanceof ArrayBuffer) {
    return Buffer.from(input);
  }
  return viewOf(input);
};

export class RelayTextDecoder {
  readonly encoding: Encoding;
  readonly fatal: boolean;
  readonly ignoreBOM: boolean;
  private readonly utf8: Utf8StreamDecoder;

  constructor(label = 'utf-8', options: TextDecoderOptions = {}) {
    this.encoding = encodingOf(label);
    this.fatal = options.fatal === true;
    this.ignoreBOM = options.ignoreBOM === true;
    this.utf8 = new Utf8StreamDecoder(this.fatal, this.ignoreBOM);
  }

  decode(input?: ArrayBuffer | ArrayBufferView, options: TextDecodeOptions = {}): string {
    const bytes = bufferOf(input);
    if (this.encoding === 'latin1') {
      return bytes.toString('latin1');
    }
    return this.utf8.decode(bytes, options.stream === true);
  }
}

export class RelayTextEncoder {
  readonly encoding = 'utf-8';

  encode(input = ''): Uint8Array {
    const bytes = Buffer.from(input, 'utf8');
    return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }
}
