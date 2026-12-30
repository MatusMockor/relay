import { type Delay, T3ClientError, type T3Client, type T3Thread } from '../ports';

export class LostLaunchFinder {
  constructor(
    private readonly client: T3Client,
    private readonly delay: Delay,
    private readonly waitsMs: readonly number[],
  ) {}

  async find(
    remoteEnvironmentId: string | undefined,
    clientRequestId: string,
  ): Promise<T3Thread | null> {
    const lookup = {
      clientRequestId,
      ...(remoteEnvironmentId === undefined ? {} : { environmentId: remoteEnvironmentId }),
    };
    for (const wait of this.waitsMs) {
      await this.delay(wait);
      const thread = await this.lookUp(lookup);
      if (thread !== null) {
        return thread;
      }
    }
    return null;
  }

  private async lookUp(lookup: {
    clientRequestId: string;
    environmentId?: string;
  }): Promise<T3Thread | null> {
    try {
      const active = await this.client.threadsByClientRequestId(lookup);
      if (active[0] !== undefined) {
        return active[0];
      }
      const archived = await this.client.threadsByClientRequestId({ ...lookup, archived: true });
      return archived[0] ?? null;
    } catch (error) {
      if (error instanceof T3ClientError && error.failure.kind !== 'sign-in-required') {
        return null;
      }
      throw error;
    }
  }
}
