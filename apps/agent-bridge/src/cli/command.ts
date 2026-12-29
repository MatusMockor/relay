import { parseArgs } from 'node:util';
import { z } from 'zod';

export const BridgeCommandNameSchema = z.enum([
  'start',
  'register-commands',
  't3-sign-in',
  'doctor',
]);
export type BridgeCommandName = z.infer<typeof BridgeCommandNameSchema>;

export interface ServiceCommand {
  readonly name: BridgeCommandName;
  readonly allowEdits: boolean;
}

export interface SetupCommand {
  readonly name: 'setup';
  readonly tokenFile: string | null;
  readonly acceptsAll: boolean;
}

export type BridgeCommand = ServiceCommand | SetupCommand;

const ALLOW_EDITS = '--allow-edits';

export const BRIDGE_USAGE = [
  'Použitie: agent-bridge <príkaz>',
  '',
  '  setup [--token-file <celá cesta>] [--yes]',
  '                              nastaví službu krok za krokom',
  '  start                       spustí službu',
  '  register-commands           zaregistruje príkazy v Discorde',
  `  t3-sign-in [${ALLOW_EDITS}]  prihlási službu do T3 Code`,
  '  doctor                      skontroluje nastavenie a spojenia',
].join('\n');

const parseSetup = (args: readonly string[]): SetupCommand | null => {
  try {
    const { values } = parseArgs({
      args: [...args],
      options: { 'token-file': { type: 'string' }, yes: { type: 'boolean' } },
      allowPositionals: false,
    });
    return {
      name: 'setup',
      tokenFile: values['token-file'] ?? null,
      acceptsAll: values.yes ?? false,
    };
  } catch {
    return null;
  }
};

export const parseCommand = (args: readonly string[]): BridgeCommand | null => {
  const [first, ...options] = args;
  if (first === 'setup') {
    return parseSetup(options);
  }
  const name = BridgeCommandNameSchema.safeParse(first).data;
  if (name === undefined) {
    return null;
  }
  if (options.length === 0) {
    return { name, allowEdits: false };
  }
  if (name === 't3-sign-in' && options.length === 1 && options[0] === ALLOW_EDITS) {
    return { name, allowEdits: true };
  }
  return null;
};
