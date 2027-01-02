import type { HermesAgentConfig } from '@relay/shared/domain';
import type { HttpTransport } from '../../http/http-transport';
import type { AgentWorkSource } from '../../work/agent-work-source';
import { HermesAuthClient } from '../hermes-auth-client';
import type { HermesSession } from '../hermes-session';
import { HermesTicketSource } from '../hermes-ticket-source';
import { DEFAULT_WATCH_TIMING, type WatchTiming } from './conversation-watch';
import { HermesAgentWork } from './hermes-agent-work';
import { HermesConnector } from './hermes-connector';
import { HermesStoredMessages } from './hermes-stored-messages';
import { CommandFailures } from './command-failures';

export interface HermesWorkInput {
  readonly config: HermesAgentConfig;
  readonly transport: HttpTransport;
  readonly session: HermesSession;
  readonly lifetime: AbortSignal;
  readonly now?: () => Date;
  readonly timing?: WatchTiming;
}

export type HermesWorkFactory = (input: HermesWorkInput) => AgentWorkSource<'hermes'>;

export const createHermesWork: HermesWorkFactory = (input) => {
  const { config, transport, session, lifetime } = input;
  const auth = new HermesAuthClient(transport, config);
  const tickets = new HermesTicketSource(auth, session, config.baseUrl);
  const messages = new HermesStoredMessages(transport, auth, session, config);
  return new HermesAgentWork({
    connector: new HermesConnector(tickets, config.baseUrl, lifetime),
    timing: input.timing ?? DEFAULT_WATCH_TIMING,
    now: input.now ?? (() => new Date()),
    commands: new CommandFailures(messages, lifetime),
    turns: messages,
  });
};
