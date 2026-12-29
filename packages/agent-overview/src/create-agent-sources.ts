import type { AgentOverviewConfig } from '@relay/shared/domain';
import type { AgentSource } from './core/agent-source';
import { UnconfiguredAgentSource } from './core/unconfigured-agent-source';
import { HermesAgentSource } from './hermes/hermes-agent-source';
import type { HermesCredentialStore } from './hermes/hermes-credentials';
import type { HttpTransport } from './http/http-transport';
import { PaperclipAgentSource } from './paperclip/paperclip-agent-source';
import { T3AgentSource } from './t3/t3-agent-source';
import type { T3CredentialStore } from './t3/t3-credentials';

export interface AgentSourcesInput {
  readonly config: AgentOverviewConfig;
  readonly transport: HttpTransport;
  readonly t3Credentials: T3CredentialStore;
  readonly hermesCredentials: HermesCredentialStore;
  readonly sshFile?: string;
  readonly now?: () => Date;
}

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
      : new HermesAgentSource({
          config: config.hermes,
          credentials: input.hermesCredentials,
          transport,
          ...clock,
        }),
    config.paperclip === null
      ? new UnconfiguredAgentSource('paperclip')
      : new PaperclipAgentSource({ config: config.paperclip, ...ssh, ...clock }),
  ];
};
