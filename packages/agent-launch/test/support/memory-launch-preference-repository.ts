import type { LaunchChoice, LaunchPreferenceRepository, SourceKind } from '../../src';

interface Preference {
  choice: LaunchChoice;
  chosenAtMs: number;
}

const containerKey = (kind: SourceKind, containerId: string): string =>
  JSON.stringify([kind, containerId]);

const newerOf = (known: Preference | null, choice: LaunchChoice, chosenAt: string): Preference => {
  const chosenAtMs = Date.parse(chosenAt);
  if (known !== null && known.chosenAtMs > chosenAtMs) {
    return known;
  }
  return { choice: structuredClone(choice), chosenAtMs };
};

export class MemoryLaunchPreferenceRepository implements LaunchPreferenceRepository {
  refusal: Error | null = null;
  private readonly remembered = new Map<string, Preference>();
  private last: Preference | null = null;

  forContainer(kind: SourceKind, containerId: string): Promise<LaunchChoice | null> {
    const preference = this.remembered.get(containerKey(kind, containerId));
    return Promise.resolve(structuredClone(preference?.choice ?? null));
  }

  lastUsed(): Promise<LaunchChoice | null> {
    return Promise.resolve(structuredClone(this.last?.choice ?? null));
  }

  remember(
    kind: SourceKind,
    containerId: string,
    choice: LaunchChoice,
    chosenAt: string,
  ): Promise<void> {
    if (this.refusal !== null) {
      return Promise.reject(this.refusal);
    }
    const key = containerKey(kind, containerId);
    this.remembered.set(key, newerOf(this.remembered.get(key) ?? null, choice, chosenAt));
    return Promise.resolve();
  }

  saveLastUsed(choice: LaunchChoice, chosenAt: string): Promise<void> {
    if (this.refusal !== null) {
      return Promise.reject(this.refusal);
    }
    this.last = newerOf(this.last, choice, chosenAt);
    return Promise.resolve();
  }
}
