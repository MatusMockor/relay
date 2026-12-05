import type { MailboxId } from '@relay/shared/domain';
import type { Logger } from '../../ports/logger';
import { errorMessage } from '../shared/mail-provider-sessions';
import type { MailboxPass } from './mailbox-pass';
import type { PassFailures } from './pass-failures';

export class BacklogFailures {
  private readonly byMailbox = new Map<MailboxId, PassFailures>();

  constructor(private readonly create: (pass: MailboxPass) => PassFailures) {}

  of(pass: MailboxPass): PassFailures {
    const known = this.byMailbox.get(pass.mailbox.id);
    if (known !== undefined) {
      return known;
    }
    const created = this.create(pass);
    this.byMailbox.set(pass.mailbox.id, created);
    return created;
  }

  async settle(failed: Set<MailboxId>, logger: Logger): Promise<void> {
    const errors: unknown[] = [];
    for (const [mailboxId, failures] of this.byMailbox) {
      await failures.finish().catch((error: unknown) => {
        failed.add(mailboxId);
        errors.push(error);
        logger.warn('Every message of the initial window failed to sync', {
          mailboxId,
          error: errorMessage(error),
        });
      });
    }
    if (errors.length > 0) {
      throw errors[0];
    }
  }
}
