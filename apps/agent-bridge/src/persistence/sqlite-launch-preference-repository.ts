import type { LaunchChoice, LaunchPreferenceRepository, SourceKind } from '@relay/agent-launch';
import { and, eq, lte } from 'drizzle-orm';
import type { BridgeDb } from './bridge-database';
import { retryWhileBusy } from './retry-while-busy';
import { containerPreferences, lastUsedChoice } from './schema';

const LAST_USED_ID = 1;

export class SqliteLaunchPreferenceRepository implements LaunchPreferenceRepository {
  constructor(private readonly db: BridgeDb) {}

  async forContainer(kind: SourceKind, containerId: string): Promise<LaunchChoice | null> {
    const [row] = await this.db
      .select({ choice: containerPreferences.choice })
      .from(containerPreferences)
      .where(
        and(eq(containerPreferences.kind, kind), eq(containerPreferences.containerId, containerId)),
      );
    return row?.choice ?? null;
  }

  async lastUsed(): Promise<LaunchChoice | null> {
    const [row] = await this.db
      .select({ choice: lastUsedChoice.choice })
      .from(lastUsedChoice)
      .where(eq(lastUsedChoice.id, LAST_USED_ID));
    return row?.choice ?? null;
  }

  async remember(
    kind: SourceKind,
    containerId: string,
    choice: LaunchChoice,
    chosenAt: string,
  ): Promise<void> {
    const chosenAtMs = Date.parse(chosenAt);
    await retryWhileBusy(() =>
      this.db
        .insert(containerPreferences)
        .values({ kind, containerId, choice, chosenAtMs })
        .onConflictDoUpdate({
          target: [containerPreferences.kind, containerPreferences.containerId],
          set: { choice, chosenAtMs },
          setWhere: lte(containerPreferences.chosenAtMs, chosenAtMs),
        })
        .run(),
    );
  }

  async saveLastUsed(choice: LaunchChoice, chosenAt: string): Promise<void> {
    const chosenAtMs = Date.parse(chosenAt);
    await retryWhileBusy(() =>
      this.db
        .insert(lastUsedChoice)
        .values({ id: LAST_USED_ID, choice, chosenAtMs })
        .onConflictDoUpdate({
          target: lastUsedChoice.id,
          set: { choice, chosenAtMs },
          setWhere: lte(lastUsedChoice.chosenAtMs, chosenAtMs),
        })
        .run(),
    );
  }
}
