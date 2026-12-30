import { ConflictError } from '@relay/engine';
import type { SessionCommit } from '../../launcher/launcher-connections';
import { Turns } from '../process/turns';

const OUTDATED = 'Discord aplikácia alebo jej vlastník sa medzitým zmenili. Prihlás sa znova.';

export class IdentityGate {
  private readonly turns = new Turns();
  private pending: Promise<void> = Promise.resolve();

  replace(work: () => Promise<void>): Promise<void> {
    return this.exclusive(async () => {
      await work();
      this.turns.next();
    });
  }

  bindSession(): SessionCommit {
    const turn = this.turns.current;
    return (write) =>
      this.exclusive(async () => {
        if (!this.turns.isLatest(turn)) {
          throw new ConflictError(OUTDATED);
        }
        await write();
      });
  }

  private exclusive(work: () => Promise<void>): Promise<void> {
    const next = this.pending.then(work);
    this.pending = next.catch(() => undefined);
    return next;
  }
}
