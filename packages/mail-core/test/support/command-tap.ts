import type { ImapFlow } from 'imapflow';
import { expect } from 'vitest';

export type CommandFault = (command: string, client: ImapFlow) => Error | null;

export const rejectedByServer = (): Error =>
  Object.assign(new Error('Command failed'), { responseStatus: 'NO' });

export const tapCommands = (
  client: ImapFlow,
  commands: string[],
  fault: CommandFault = () => null,
): void => {
  const original: unknown = Reflect.get(client, 'exec');
  expect(typeof original).toBe('function');
  if (typeof original !== 'function') {
    return;
  }
  Reflect.set(client, 'exec', async (command: string, ...rest: unknown[]): Promise<unknown> => {
    commands.push(command);
    const error = fault(command, client);
    if (error !== null) {
      return Promise.reject(error);
    }
    const result: unknown = await Reflect.apply(original, client, [command, ...rest]);
    return result;
  });
};
