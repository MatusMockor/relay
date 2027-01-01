import { ValidationError } from '@relay/engine';
import type { OpenAttachmentInput } from '@relay/shared/ipc';
import {
  type AttachmentLauncher,
  type AttachmentRefusal,
  AttachmentRefusedError,
} from '../files/attachment-launcher';

const MESSAGES: Readonly<Record<AttachmentRefusal, string>> = {
  unsafeType:
    'Tento typ súboru sa z bezpečnostných dôvodov nedá otvoriť z Relay. Otvor ho priamo v službe, z ktorej prišiel.',
  unprotected:
    'Súbor sa nepodarilo bezpečne pripraviť na otvorenie. Otvor ho priamo v službe, z ktorej prišiel.',
};

export class ReceivedFileOpener {
  constructor(private readonly launcher: Pick<AttachmentLauncher, 'open'>) {}

  async open(file: OpenAttachmentInput): Promise<void> {
    try {
      await this.launcher.open(file);
    } catch (error) {
      if (error instanceof AttachmentRefusedError) {
        throw new ValidationError(MESSAGES[error.reason]);
      }
      throw error;
    }
  }
}
