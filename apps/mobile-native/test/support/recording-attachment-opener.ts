import type {
  AttachmentOpener,
  OpenableAttachment,
} from '../../src/features/thread/attachment-opening';

export class RecordingAttachmentOpener implements AttachmentOpener {
  readonly opened: OpenableAttachment[] = [];
  private readonly held: (() => void)[] = [];

  constructor(private readonly holdOpens = false) {}

  open(attachment: OpenableAttachment): Promise<void> {
    this.opened.push(attachment);
    if (!this.holdOpens) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.held.push(resolve);
    });
  }

  release(): void {
    this.held.splice(0).forEach((resolve) => {
      resolve();
    });
  }
}
