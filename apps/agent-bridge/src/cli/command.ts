import { z } from 'zod';

export const BridgeCommandNameSchema = z.enum([
  'start',
  'register-commands',
  't3-sign-in',
  'doctor',
]);
export type BridgeCommandName = z.infer<typeof BridgeCommandNameSchema>;

export interface BridgeCommand {
  readonly name: BridgeCommandName;
  readonly allowEdits: boolean;
}

const ALLOW_EDITS = '--allow-edits';

export const BRIDGE_USAGE = [
  'Použitie: agent-bridge <príkaz>',
  '',
  '  start                       spustí službu',
  '  register-commands           zaregistruje príkazy v Discorde',
  `  t3-sign-in [${ALLOW_EDITS}]  prihlási službu do T3 Code`,
  '  doctor                      skontroluje nastavenie a spojenia',
].join('\n');

export const parseCommand = (args: readonly string[]): BridgeCommand | null => {
  const [first, ...options] = args;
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
