import type { LaunchChoice, LaunchPreferenceRepository, SourceKind } from '../../src';

const containerKey = (kind: SourceKind, containerId: string): string =>
  JSON.stringify([kind, containerId]);

export class MemoryLaunchPreferenceRepository implements LaunchPreferenceRepository {
  private readonly remembered = new Map<string, LaunchChoice>();
  private last: LaunchChoice | null = null;

  forContainer(kind: SourceKind, containerId: string): Promise<LaunchChoice | null> {
    const choice = this.remembered.get(containerKey(kind, containerId)) ?? null;
    return Promise.resolve(structuredClone(choice));
  }

  lastUsed(): Promise<LaunchChoice | null> {
    return Promise.resolve(structuredClone(this.last));
  }

  remember(kind: SourceKind, containerId: string, choice: LaunchChoice): Promise<void> {
    this.remembered.set(containerKey(kind, containerId), structuredClone(choice));
    return Promise.resolve();
  }

  saveLastUsed(choice: LaunchChoice): Promise<void> {
    this.last = structuredClone(choice);
    return Promise.resolve();
  }
}
