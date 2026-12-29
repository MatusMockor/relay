import { eq } from 'drizzle-orm';
import type { IdentifyWindow, IdentifyWindowRepository } from '../discord';
import type { BridgeDb } from './bridge-database';
import { retryWhileBusy } from './retry-while-busy';
import { identifyWindows } from './schema';

export class SqliteIdentifyWindowRepository implements IdentifyWindowRepository {
  constructor(private readonly db: BridgeDb) {}

  async find(applicationId: string): Promise<IdentifyWindow | null> {
    const [row] = await this.db
      .select({ startedAtMs: identifyWindows.startedAtMs, used: identifyWindows.used })
      .from(identifyWindows)
      .where(eq(identifyWindows.applicationId, applicationId));
    return row ?? null;
  }

  async save(
    applicationId: string,
    { startedAtMs, used }: IdentifyWindow,
    signal: AbortSignal,
  ): Promise<void> {
    await retryWhileBusy(
      () =>
        this.db
          .insert(identifyWindows)
          .values({ applicationId, startedAtMs, used })
          .onConflictDoUpdate({
            target: identifyWindows.applicationId,
            set: { startedAtMs, used },
          })
          .run(),
      signal,
    );
  }
}
