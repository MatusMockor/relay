import type { AgentWorkRequest } from '@relay/shared';

export interface RequestProps<Kind extends AgentWorkRequest['kind']> {
  readonly request: Extract<AgentWorkRequest, { readonly kind: Kind }>;
  readonly blocked: boolean;
}
