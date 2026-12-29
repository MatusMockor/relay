import type { SourceKind } from '@relay/agent-launch';

export interface ContainerGroup {
  readonly kind: SourceKind;
  readonly prefix: string;
}

interface StoredContainer {
  readonly kind: SourceKind;
  readonly containerId: string;
}

export const belongsTo = ({ kind, prefix }: ContainerGroup, container: StoredContainer): boolean =>
  container.kind === kind && container.containerId.startsWith(prefix);
