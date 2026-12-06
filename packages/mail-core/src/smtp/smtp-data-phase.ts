import type { Logger } from 'nodemailer/lib/shared';
import { z } from 'zod';

const DataSentEntrySchema = z.object({
  tnx: z.literal('message'),
  outByteCount: z.number(),
});

const ignore = (): void => undefined;

export class SmtpDataPhase {
  private sent = false;

  readonly logger: Logger = {
    level: ignore,
    trace: ignore,
    debug: ignore,
    info: (entry: unknown) => {
      if (DataSentEntrySchema.safeParse(entry).success) {
        this.sent = true;
      }
    },
    warn: ignore,
    error: ignore,
    fatal: ignore,
  };

  dataSent(): boolean {
    return this.sent;
  }
}
