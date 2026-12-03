import { Buffer } from '../shims/buffer';

const BOM_LENGTH = 3;

const isContinuation = (byte: number): boolean => (byte & 0xc0) === 0x80;

const sequenceLength = (lead: number): number => {
  if (lead >= 0xf0) {
    return 4;
  }
  if (lead >= 0xe0) {
    return 3;
  }
  if (lead >= 0xc0) {
    return 2;
  }
  return 1;
};

const incompleteTailLength = (bytes: Buffer): number => {
  const limit = Math.min(BOM_LENGTH, bytes.length);
  for (let back = 1; back <= limit; back += 1) {
    const byte = bytes[bytes.length - back] ?? 0;
    if (!isContinuation(byte)) {
      return sequenceLength(byte) > back ? back : 0;
    }
  }
  return 0;
};

const hasBom = (bytes: Buffer): boolean =>
  bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;

export class Utf8StreamDecoder {
  private pending = Buffer.alloc(0);
  private atStart = true;

  constructor(
    private readonly fatal: boolean,
    private readonly ignoreBOM: boolean,
  ) {}

  decode(chunk: Buffer, stream: boolean): string {
    const bytes = Buffer.concat([this.pending, chunk]);
    const held = stream ? incompleteTailLength(bytes) : 0;
    const complete = bytes.subarray(0, bytes.length - held) as Buffer;
    this.pending = Buffer.from(bytes.subarray(bytes.length - held));
    const body = this.withoutBom(complete);
    this.atStart = !stream || (this.atStart && complete.length === 0);
    return this.text(body);
  }

  private withoutBom(bytes: Buffer): Buffer {
    if (!this.atStart || this.ignoreBOM || !hasBom(bytes)) {
      return bytes;
    }
    return bytes.subarray(BOM_LENGTH) as Buffer;
  }

  private text(bytes: Buffer): string {
    const text = bytes.toString('utf8');
    if (this.fatal && !Buffer.from(text, 'utf8').equals(bytes)) {
      this.pending = Buffer.alloc(0);
      this.atStart = true;
      throw new TypeError('The encoded data was not valid for encoding utf-8');
    }
    return text;
  }
}
