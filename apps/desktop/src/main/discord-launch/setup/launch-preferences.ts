import type { JsonDocument } from '@relay/local-runtime';
import { z } from 'zod';

export const LaunchPreferencesSchema = z.object({
  enabled: z.boolean().default(false),
  registeredApplicationId: z.string().nullable().default(null),
});
export type LaunchPreferences = z.infer<typeof LaunchPreferencesSchema>;

const DEFAULTS: LaunchPreferences = { enabled: false, registeredApplicationId: null };

export class LaunchPreferencesStore {
  private pending: Promise<unknown> = Promise.resolve();

  constructor(private readonly file: JsonDocument<LaunchPreferences>) {}

  async load(): Promise<LaunchPreferences> {
    return (await this.file.read()) ?? DEFAULTS;
  }

  update(patch: Partial<LaunchPreferences>): Promise<void> {
    const next = this.pending.then(async () => {
      await this.file.write({ ...(await this.load()), ...patch });
    });
    this.pending = next.catch(() => undefined);
    return next;
  }
}
