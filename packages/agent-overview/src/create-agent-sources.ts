import type { AgentOverviewConfig, HermesAgentConfig } from '@relay/shared/domain';
import type { AgentSource } from './core/agent-source';
import { UnconfiguredAgentSource } from './core/unconfigured-agent-source';
import { HermesAgentSource } from './hermes/hermes-agent-source';
import { HermesAuthClient } from './hermes/hermes-auth-client';
import type { HermesSession } from './hermes/hermes-session';
import { HermesTicketSource } from './hermes/hermes-ticket-source';
import { HermesStoredMessages } from './hermes/work/hermes-stored-messages';
import type { HttpTransport } from './http/http-transport';
import { PaperclipAgentSource } from './paperclip/paperclip-agent-source';
import { T3AgentSource } from './t3/t3-agent-source';
import type { T3CredentialStore } from './t3/t3-credentials';

export interface AgentSourcesInput {
  readonly config: AgentOverviewConfig;
  readonly transport: HttpTransport;
  readonly t3Credentials: T3CredentialStore;
  readonly hermesSession: HermesSession;
  readonly sshFile?: string;
  readonly now?: () => Date;
}

const createHermesSource = (config: HermesAgentConfig, input: AgentSourcesInput): AgentSource => {
  const { transport, hermesSession: session, now } = input;
  const auth = new HermesAuthClient(transport, config);
  return new HermesAgentSource({
    config,
    tickets: new HermesTicketSource(auth, session, config.baseUrl),
    turns: new HermesStoredMessages(transport, auth, session, config),
    ...(now === undefined ? {} : { now }),
  });
};

export const createAgentSources = (input: AgentSourcesInput): AgentSource[] => {
  const { config, transport } = input;
  const clock = input.now === undefined ? {} : { now: input.now };
  const ssh = input.sshFile === undefined ? {} : { sshFile: input.sshFile };
  return [
    config.t3 === null
      ? new UnconfiguredAgentSource('t3')
      : new T3AgentSource({
          config: config.t3,
          credentials: input.t3Credentials,
          transport,
          ...clock,
        }),
    config.hermes === null
      ? new UnconfiguredAgentSource('hermes')
      : createHermesSource(config.hermes, input),
    config.paperclip === null
      ? new UnconfiguredAgentSource('paperclip')
      : new PaperclipAgentSource({ config: config.paperclip, ...ssh, ...clock }),
  ];
};
