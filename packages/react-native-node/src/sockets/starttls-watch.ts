export type StartTlsCommand =
  | { readonly kind: 'imap'; readonly tag: string }
  | { readonly kind: 'smtp' };

export type ReplyProgress = 'incomplete' | 'complete' | 'invalid';

const STARTTLS_LINE = /^(?:(\S+) )?STARTTLS\r\n$/i;
const SMTP_FINAL_LINE = /^\d{3} /;
const MAX_COMMAND_BYTES = 128;
const MAX_LINE_LENGTH = 8192;

const latin1 = (bytes: Uint8Array): string => {
  let text = '';
  for (const byte of bytes) {
    text += String.fromCharCode(byte);
  }
  return text;
};

export const startTlsCommandOf = (data: Uint8Array): StartTlsCommand | undefined => {
  if (data.byteLength > MAX_COMMAND_BYTES) {
    return undefined;
  }
  const match = STARTTLS_LINE.exec(latin1(data));
  if (match === null) {
    return undefined;
  }
  const tag = match[1];
  return tag === undefined ? { kind: 'smtp' } : { kind: 'imap', tag };
};

const isFinalLine = (command: StartTlsCommand, line: string): boolean =>
  command.kind === 'imap' ? line.startsWith(`${command.tag} `) : SMTP_FINAL_LINE.test(line);

export class StartTlsWatch {
  private partial = '';
  private progress: ReplyProgress = 'incomplete';

  constructor(private readonly command: StartTlsCommand) {}

  get state(): ReplyProgress {
    return this.progress;
  }

  feed(chunk: Uint8Array): ReplyProgress {
    if (this.progress !== 'incomplete') {
      return this.progress;
    }
    const lines = `${this.partial}${latin1(chunk)}`.split('\r\n');
    this.partial = lines.pop() ?? '';
    const final = lines.findIndex((line) => isFinalLine(this.command, line));
    if (final !== -1) {
      const trailing = final < lines.length - 1 || this.partial !== '';
      this.progress = trailing ? 'invalid' : 'complete';
      return this.progress;
    }
    if (this.partial.length > MAX_LINE_LENGTH) {
      this.progress = 'invalid';
    }
    return this.progress;
  }
}
