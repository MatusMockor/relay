import type { SourceContainer, SourceKind, SourceMessage } from '@relay/agent-launch';

export interface PreferenceContainer {
  readonly kind: SourceKind;
  readonly id: string;
  readonly label: string;
}

export interface LaunchSource {
  readonly container: SourceContainer;
  readonly preference: PreferenceContainer | null;
  readonly messages: SourceMessage[];
}
