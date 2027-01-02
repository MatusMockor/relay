import {
  HermesAuthClient,
  type HermesCredentials,
  type HermesSession,
  NodeHttpTransport,
} from '../../src';
import { HermesAgentSource } from '../../src/hermes/hermes-agent-source';
import { HermesTicketSource } from '../../src/hermes/hermes-ticket-source';
import { HermesStoredMessages } from '../../src/hermes/work/hermes-stored-messages';
import { MemoryCredentials } from './memory-credentials';
import { NOW } from './reading';

export const hermesCredentials = (
  credentials: Partial<HermesCredentials> & Pick<HermesCredentials, 'baseUrl'>,
) =>
  new MemoryCredentials<HermesCredentials>({
    provider: 'sample',
    accessToken: 'access-1',
    refreshToken: 'refresh-1',
    ...credentials,
  });

export const hermesSource = (input: {
  readonly baseUrl: string;
  readonly session: HermesSession;
  readonly signInProvider?: string;
  readonly now?: () => Date;
  readonly idleMs?: number;
  readonly maxAgeMs?: number;
}) => {
  const config = { baseUrl: input.baseUrl, signInProvider: input.signInProvider ?? 'sample' };
  const transport = new NodeHttpTransport();
  const auth = new HermesAuthClient(transport, config);
  return new HermesAgentSource({
    config,
    tickets: new HermesTicketSource(auth, input.session, config.baseUrl),
    turns: new HermesStoredMessages(transport, auth, input.session, config),
    now: input.now ?? (() => NOW),
    ...(input.idleMs === undefined ? {} : { idleMs: input.idleMs }),
    ...(input.maxAgeMs === undefined ? {} : { maxAgeMs: input.maxAgeMs }),
  });
};
