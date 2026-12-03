export type StartTlsCommand =
  | { readonly kind: 'imap'; readonly tag: string }
  | { readonly kind: 'smtp' };

export type ReplyProgress = 'incomplete' | 'complete' | 'invalid';

export interface ReplyFeed {
  readonly progress: ReplyProgress;
  readonly replyBytes: number;
}

const LINE_END = '\r\n';

const STARTTLS_LINE = /^(?:(\S+) )?STARTTLS\r\n$/i;
const SMTP_FINAL_LINE = /^\d{3}(?: |$)/;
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

  feed(chunk: Uint8Array): ReplyFeed {
    if (this.progress !== 'incomplete') {
      this.progress = 'invalid';
      return { progress: this.progress, replyBytes: 0 };
    }
    const text = `${this.partial}${latin1(chunk)}`;
    const replyEnd = this.finalLineEnd(text);
    if (replyEnd !== undefined) {
      this.progress = replyEnd === text.length ? 'complete' : 'invalid';
      return { progress: this.progress, replyBytes: replyEnd - this.partial.length };
    }
    const lastLineEnd = text.lastIndexOf(LINE_END);
    this.partial = lastLineEnd === -1 ? text : text.slice(lastLineEnd + LINE_END.length);
    this.progress = this.partial.length > MAX_LINE_LENGTH ? 'invalid' : 'incomplete';
    return {
      progress: this.progress,
      replyBytes: this.progress === 'invalid' ? 0 : chunk.byteLength,
    };
  }

  private finalLineEnd(text: string): number | undefined {
    let start = 0;
    for (let end = text.indexOf(LINE_END); end !== -1; end = text.indexOf(LINE_END, start)) {
      if (isFinalLine(this.command, text.slice(start, end))) {
        return end + LINE_END.length;
      }
      start = end + LINE_END.length;
    }
    return undefined;
  }
}
