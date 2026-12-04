import { Buffer } from '../shims/buffer';
import { Utf8StreamDecoder } from './utf8-stream-decoder';
import { decodeWindows1252 } from './windows-1252';

type Encoding = 'utf-8' | 'windows-1252';

interface TextDecoderOptions {
  fatal?: boolean;
  ignoreBOM?: boolean;
}

interface TextDecodeOptions {
  stream?: boolean;
}

const UTF8_LABELS = ['unicode-1-1-utf-8', 'unicode11utf8', 'unicode20utf8', 'utf-8', 'utf8'];

const WINDOWS_1252_LABELS = [
  'ansi_x3.4-1968',
  'ascii',
  'cp1252',
  'cp819',
  'csisolatin1',
  'ibm819',
  'iso-8859-1',
  'iso-ir-100',
  'iso8859-1',
  'iso88591',
  'iso_8859-1',
  'iso_8859-1:1987',
  'l1',
  'latin1',
  'us-ascii',
  'windows-1252',
  'x-cp1252',
];

const LABELS = new Map<string, Encoding>([
  ...UTF8_LABELS.map((label): [string, Encoding] => [label, 'utf-8']),
  ...WINDOWS_1252_LABELS.map((label): [string, Encoding] => [label, 'windows-1252']),
]);

const encodingOf = (label: string): Encoding => {
  const encoding = LABELS.get(label.trim().toLowerCase());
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
    if (this.encoding === 'windows-1252') {
      return decodeWindows1252(bytes);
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
