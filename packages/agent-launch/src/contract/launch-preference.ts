import type { LaunchChoice } from './launch';
import type { SourceKind } from './source';

export interface LaunchPreferenceRepository {
  forContainer(kind: SourceKind, containerId: string): Promise<LaunchChoice | null>;
  lastUsed(): Promise<LaunchChoice | null>;
  remember(
    kind: SourceKind,
    containerId: string,
    choice: LaunchChoice,
    chosenAt: string,
  ): Promise<void>;
  saveLastUsed(choice: LaunchChoice, chosenAt: string): Promise<void>;
}
