import type { HermesAgentConfig } from '@relay/shared/domain';
import type { HttpTransport } from '../../http/http-transport';
import type { AgentWorkSource } from '../../work/agent-work-source';
import { unsupportedAgentWork } from '../../work/unsupported-agent-work';
import type { HermesSession } from '../hermes-session';

export interface HermesWorkInput {
  readonly config: HermesAgentConfig;
  readonly transport: HttpTransport;
  readonly session: HermesSession;
  readonly lifetime: AbortSignal;
  readonly now?: () => Date;
}

export type HermesWorkFactory = (input: HermesWorkInput) => AgentWorkSource<'hermes'>;

export const createHermesWork: HermesWorkFactory = () => unsupportedAgentWork('hermes');
