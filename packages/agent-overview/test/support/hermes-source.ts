import {
  HermesAuthClient,
  type HermesCredentials,
  type HermesSession,
  NodeHttpTransport,
} from '../../src';
import { HermesAgentSource } from '../../src/hermes/hermes-agent-source';
import { HermesTicketSource } from '../../src/hermes/hermes-ticket-source';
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
}) => {
  const config = { baseUrl: input.baseUrl, signInProvider: input.signInProvider ?? 'sample' };
  return new HermesAgentSource({
    config,
    tickets: new HermesTicketSource(
      new HermesAuthClient(new NodeHttpTransport(), config),
      input.session,
      config.baseUrl,
    ),
    now: input.now ?? (() => NOW),
  });
};
