import type { DefaultModelRepository, ModelReference } from '@relay/agent-launch';
import { eq } from 'drizzle-orm';
import type { BridgeDb } from './bridge-database';
import { retryWhileBusy } from './retry-while-busy';
import { defaultModel } from './schema';

const DEFAULT_MODEL_ID = 1;

export class SqliteDefaultModelRepository implements DefaultModelRepository {
  constructor(private readonly db: BridgeDb) {}

  async find(): Promise<ModelReference | null> {
    const [row] = await this.db
      .select({
        instanceId: defaultModel.instanceId,
        driverKind: defaultModel.driverKind,
        model: defaultModel.model,
      })
      .from(defaultModel)
      .where(eq(defaultModel.id, DEFAULT_MODEL_ID));
    return row ?? null;
  }

  async save({ instanceId, driverKind, model }: ModelReference): Promise<void> {
    const values = { instanceId, driverKind, model };
    await retryWhileBusy(() =>
      this.db
        .insert(defaultModel)
        .values({ id: DEFAULT_MODEL_ID, ...values })
        .onConflictDoUpdate({ target: defaultModel.id, set: values })
        .run(),
    );
  }
}
