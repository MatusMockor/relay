import type { LaunchChoice, LaunchPreferenceRepository, SourceKind } from '@relay/agent-launch';
import type { JsonDocument } from '@relay/local-runtime';
import { LauncherChoiceSchema } from '@relay/shared/domain';
import { z } from 'zod';
import { belongsTo, type ContainerGroup } from './connection-history';
import { QueuedDocument } from './queued-document';
import { SourceKindSchema } from './source-kind-schema';

const MAX_REMEMBERED = 500;

export const LaunchPreferencesSchema = z.object({
  version: z.literal(1),
  lastUsed: LauncherChoiceSchema.nullable(),
  remembered: z.array(
    z.object({ kind: SourceKindSchema, containerId: z.string(), choice: LauncherChoiceSchema }),
  ),
});
export type LaunchPreferences = z.infer<typeof LaunchPreferencesSchema>;

export class JsonLaunchPreferences implements LaunchPreferenceRepository {
  private readonly preferences: QueuedDocument<LaunchPreferences>;

  constructor(document: JsonDocument<LaunchPreferences>) {
    this.preferences = new QueuedDocument(document, {
      version: 1,
      lastUsed: null,
      remembered: [],
    });
  }

  async forContainer(kind: SourceKind, containerId: string): Promise<LaunchChoice | null> {
    const { remembered } = await this.preferences.read();
    const entry = remembered.find((item) => item.kind === kind && item.containerId === containerId);
    return entry?.choice ?? null;
  }

  async lastUsed(): Promise<LaunchChoice | null> {
    const { lastUsed } = await this.preferences.read();
    return lastUsed;
  }

  remember(kind: SourceKind, containerId: string, choice: LaunchChoice): Promise<void> {
    return this.preferences.update((current) => ({
      ...current,
      remembered: [
        ...current.remembered.filter(
          (item) => item.kind !== kind || item.containerId !== containerId,
        ),
        { kind, containerId, choice },
      ].slice(-MAX_REMEMBERED),
    }));
  }

  forget(group: ContainerGroup): Promise<void> {
    return this.preferences.update((current) => ({
      ...current,
      remembered: current.remembered.filter((entry) => !belongsTo(group, entry)),
    }));
  }

  saveLastUsed(choice: LaunchChoice): Promise<void> {
    return this.preferences.update((current) => ({ ...current, lastUsed: choice }));
  }
}
