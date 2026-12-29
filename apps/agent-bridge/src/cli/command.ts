import { z } from 'zod';

export const BridgeCommandSchema = z.enum(['start', 'register-commands', 't3-sign-in', 'doctor']);
export type BridgeCommand = z.infer<typeof BridgeCommandSchema>;

export const BRIDGE_USAGE = `agent-bridge ${BridgeCommandSchema.options.join(' | ')}`;

export const parseCommand = (args: readonly string[]): BridgeCommand | null => {
  if (args.length !== 1) {
    return null;
  }
  return BridgeCommandSchema.safeParse(args[0]).data ?? null;
};
