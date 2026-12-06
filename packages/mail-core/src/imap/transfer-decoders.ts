export interface TransferDecoder {
  write(chunk: Buffer): Buffer;
  end(): Buffer;
}

const NON_BASE64 = /[^a-zA-Z0-9+/=]/g;

class Base64Decoder implements TransferDecoder {
  private carry = '';

  write(chunk: Buffer): Buffer {
    const text = `${this.carry}${chunk.toString('ascii').replace(NON_BASE64, '')}`;
    const usable = text.length - (text.length % 4);
    this.carry = text.slice(usable);
    return Buffer.from(text.slice(0, usable), 'base64');
  }

  end(): Buffer {
    const rest = this.carry;
    this.carry = '';
    return Buffer.from(rest, 'base64');
  }
}

const MAX_QP_TAIL = 1_024;
const HEX_PAIR = /^[0-9A-Fa-f]{2}$/;
const HEX_DIGIT = /^[0-9A-Fa-f]$/;

const isBlank = (char: string | undefined): boolean => char === ' ' || char === '\t';

const blankRunStart = (text: string, end: number): number => {
  let start = end;
  while (start > 0 && isBlank(text[start - 1])) {
    start -= 1;
  }
  return start;
};

const trimBlanks = (text: string): string => text.slice(0, blankRunStart(text, text.length));

const trimBeforeBreaks = (text: string, trimLast: boolean): string => {
  const pieces = text.split('\r');
  const last = pieces.length - 1;
  return pieces
    .map((piece, index) => (index < last || trimLast ? trimBlanks(piece) : piece))
    .join('\r');
};

const openTailStart = (open: string): number => {
  if (open.endsWith('\r')) {
    return open.endsWith('=\r') ? open.length - 2 : open.length - 1;
  }
  const end = open.length;
  if (end >= 2 && open[end - 2] === '=' && HEX_DIGIT.test(open[end - 1] ?? '')) {
    return end - 2;
  }
  const blanks = blankRunStart(open, end);
  return open[blanks - 1] === '=' ? blanks - 1 : blanks;
};

const decodeEscapes = (text: string): Buffer => {
  const bytes: number[] = [];
  for (let index = 0; index < text.length; index += 1) {
    const hex = text.slice(index + 1, index + 3);
    if (text[index] === '=' && HEX_PAIR.test(hex)) {
      bytes.push(Number.parseInt(hex, 16));
      index += 2;
      continue;
    }
    bytes.push(text.charCodeAt(index) & 0xff);
  }
  return Buffer.from(bytes);
};

const decodeLine = (line: string): Buffer => {
  const body = trimBeforeBreaks(line, true);
  if (body.endsWith('=\r')) {
    return decodeEscapes(body.slice(0, -2));
  }
  if (body.endsWith('=')) {
    return decodeEscapes(body.slice(0, -1));
  }
  return Buffer.concat([decodeEscapes(body), Buffer.from('\n', 'latin1')]);
};

class QuotedPrintableDecoder implements TransferDecoder {
  private carry = '';

  write(chunk: Buffer): Buffer {
    const lines = `${this.carry}${chunk.toString('latin1')}`.split('\n');
    const open = trimBeforeBreaks(lines.pop() ?? '', false);
    const cut = Math.max(openTailStart(open), open.length - MAX_QP_TAIL);
    this.carry = open.slice(cut);
    return Buffer.concat([...lines.map(decodeLine), decodeEscapes(open.slice(0, cut))]);
  }

  end(): Buffer {
    const rest = this.carry;
    this.carry = '';
    const trimmed = trimBeforeBreaks(rest, true);
    return decodeEscapes(trimmed.endsWith('=') ? trimmed.slice(0, -1) : trimmed);
  }
}

const IDENTITY: TransferDecoder = {
  write: (chunk) => chunk,
  end: () => Buffer.alloc(0),
};

export const transferDecoder = (encoding: string): TransferDecoder => {
  if (encoding === 'base64') {
    return new Base64Decoder();
  }
  if (encoding === 'quoted-printable') {
    return new QuotedPrintableDecoder();
  }
  return IDENTITY;
};
