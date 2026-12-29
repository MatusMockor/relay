import { T3SignIn, T3SignInError, type T3SignInFailure } from '@relay/agent-launch';
import { parseBridgeEnv } from '../../config/bridge-env';
import { FileT3SessionStore } from '../../secrets/file-t3-session-store';
import { type CliContext, ExitCode, printLine } from '../cli-context';
import { readSecret } from '../read-secret';

const CLIENT_NAME = 'Relay agent bridge';

const FAILURES: Readonly<Record<T3SignInFailure, string>> = {
  'pairing-rejected': 'T3 Code kód odmietol. Vytvor nový kód a skús to znova.',
  unreachable: 'T3 Code neodpovedá. Skontroluj, či beží, a adresu T3_MCP_URL.',
  protocol: 'T3 Code odpovedal nečakane. Skontroluj jeho verziu a adresu T3_MCP_URL.',
};

export const signInWithCode = async (
  context: CliContext,
  pairingCode: string,
  allowEdits: boolean,
): Promise<ExitCode> => {
  const { stdout, stderr, clock } = context;
  if (pairingCode === '') {
    printLine(stderr, 'Párovací kód je prázdny.');
    return ExitCode.failed;
  }
  const env = parseBridgeEnv(context.env);
  const store = new FileT3SessionStore(env.AGENT_BRIDGE_DATA_DIR);
  try {
    const session = await new T3SignIn({ mcpUrl: env.T3_MCP_URL, store, clock }).signIn({
      pairingCode,
      access: allowEdits ? 'auto-accept-edits' : 'approval-required',
      clientName: CLIENT_NAME,
    });
    printLine(stdout, `Prihlásenie platí do ${session.expiresAt.slice(0, 10)}.`);
    return ExitCode.ok;
  } catch (error) {
    if (!(error instanceof T3SignInError)) {
      throw error;
    }
    printLine(stderr, FAILURES[error.failure]);
    return ExitCode.failed;
  }
};

export const signInToT3 = async (context: CliContext, allowEdits: boolean): Promise<ExitCode> => {
  parseBridgeEnv(context.env);
  const { stdin, stdout } = context;
  const pairingCode = await readSecret(stdin, stdout, 'Párovací kód z T3 Code (nezobrazí sa): ');
  return signInWithCode(context, pairingCode, allowEdits);
};
