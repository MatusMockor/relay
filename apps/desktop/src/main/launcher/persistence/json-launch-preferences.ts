import type {
  DefaultModelRepository,
  LaunchChoice,
  LaunchPreferenceRepository,
  ModelReference,
  SourceKind,
} from '@relay/agent-launch';
import type { JsonDocument } from '@relay/local-runtime';
import {
  IsoDateTimeSchema,
  LauncherChoiceSchema,
  LauncherModelReferenceSchema,
} from '@relay/shared/domain';
import { z } from 'zod';
import { belongsTo, type ContainerGroup } from './connection-history';
import { QueuedDocument } from './queued-document';
import { SourceKindSchema } from './source-kind-schema';

const MAX_REMEMBERED = 500;

const ChosenAtSchema = IsoDateTimeSchema.nullable().default(null);

export const LaunchPreferencesSchema = z.object({
  version: z.literal(1),
  lastUsed: LauncherChoiceSchema.nullable(),
  lastUsedAt: ChosenAtSchema,
  defaultModel: LauncherModelReferenceSchema.nullable().default(null),
  remembered: z.array(
    z.object({
      kind: SourceKindSchema,
      containerId: z.string(),
      choice: LauncherChoiceSchema,
      chosenAt: ChosenAtSchema,
    }),
  ),
});
export type LaunchPreferences = z.infer<typeof LaunchPreferencesSchema>;

const isNewer = (known: string | null | undefined, chosenAt: string): boolean =>
  Date.parse(known ?? '') > Date.parse(chosenAt);

export class JsonLaunchPreferences implements LaunchPreferenceRepository, DefaultModelRepository {
  private readonly preferences: QueuedDocument<LaunchPreferences>;

  constructor(document: JsonDocument<LaunchPreferences>) {
    this.preferences = new QueuedDocument(document, {
      version: 1,
      lastUsed: null,
      lastUsedAt: null,
      defaultModel: null,
      remembered: [],
    });
  }

  async find(): Promise<ModelReference | null> {
    const { defaultModel } = await this.preferences.read();
    return defaultModel;
  }

  save({ instanceId, driverKind, model }: ModelReference): Promise<void> {
    return this.preferences.update((current) => ({
      ...current,
      defaultModel: { instanceId, driverKind, model },
    }));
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

  remember(
    kind: SourceKind,
    containerId: string,
    choice: LaunchChoice,
    chosenAt: string,
  ): Promise<void> {
    return this.preferences.update((current) => {
      const isSame = (item: LaunchPreferences['remembered'][number]): boolean =>
        item.kind === kind && item.containerId === containerId;
      if (isNewer(current.remembered.find(isSame)?.chosenAt, chosenAt)) {
        return current;
      }
      return {
        ...current,
        remembered: [
          ...current.remembered.filter((item) => !isSame(item)),
          { kind, containerId, choice, chosenAt },
        ].slice(-MAX_REMEMBERED),
      };
    });
  }

  forget(group: ContainerGroup): Promise<void> {
    return this.preferences.update((current) => ({
      ...current,
      remembered: current.remembered.filter((entry) => !belongsTo(group, entry)),
    }));
  }

  saveLastUsed(choice: LaunchChoice, chosenAt: string): Promise<void> {
    return this.preferences.update((current) =>
      isNewer(current.lastUsedAt, chosenAt)
        ? current
        : { ...current, lastUsed: choice, lastUsedAt: chosenAt },
    );
  }
}
