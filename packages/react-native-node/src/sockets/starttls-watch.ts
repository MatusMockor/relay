export type StartTlsCommand =
  | { readonly kind: 'imap'; readonly tag: string }
  | { readonly kind: 'smtp' };

export type ReplyProgress = 'incomplete' | 'accepted' | 'refused' | 'invalid';

export interface ReplyFeed {
  readonly progress: ReplyProgress;
  readonly replyBytes: number;
}

const LINE_END = '\r\n';

const STARTTLS_LINE = /^(?:(\S+) )?STARTTLS\r\n$/i;
const SMTP_FINAL_LINE = /^\d{3}(?: |$)/;
const SMTP_ACCEPTED = /^220(?: |$)/;
const IMAP_ACCEPTED = /^OK(?: |$)/i;
export const MAX_COMMAND_BYTES = 128;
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

const isAccepted = (command: StartTlsCommand, line: string): boolean =>
  command.kind === 'imap'
    ? IMAP_ACCEPTED.test(line.slice(command.tag.length + 1))
    : SMTP_ACCEPTED.test(line);

interface FinalLine {
  readonly end: number;
  readonly accepted: boolean;
}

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
    const final = this.finalLine(text);
    if (final?.accepted === false) {
      this.progress = 'refused';
      return { progress: this.progress, replyBytes: chunk.byteLength };
    }
    if (final !== undefined) {
      this.progress = final.end === text.length ? 'accepted' : 'invalid';
      return { progress: this.progress, replyBytes: final.end - this.partial.length };
    }
    const lastLineEnd = text.lastIndexOf(LINE_END);
    this.partial = lastLineEnd === -1 ? text : text.slice(lastLineEnd + LINE_END.length);
    this.progress = this.partial.length > MAX_LINE_LENGTH ? 'invalid' : 'incomplete';
    return {
      progress: this.progress,
      replyBytes: this.progress === 'invalid' ? 0 : chunk.byteLength,
    };
  }

  private finalLine(text: string): FinalLine | undefined {
    let start = 0;
    for (let end = text.indexOf(LINE_END); end !== -1; end = text.indexOf(LINE_END, start)) {
      const line = text.slice(start, end);
      if (isFinalLine(this.command, line)) {
        return { end: end + LINE_END.length, accepted: isAccepted(this.command, line) };
      }
      start = end + LINE_END.length;
    }
    return undefined;
  }
}
