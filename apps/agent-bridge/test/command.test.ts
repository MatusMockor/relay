import { describe, expect, it } from 'vitest';
import { parseCommand } from '../src/cli/command';

describe('parseCommand', () => {
  it.each(['start', 'register-commands', 't3-sign-in', 'doctor'])('accepts %s', (name) => {
    expect(parseCommand([name])).toBe(name);
  });

  it.each([[[]], [['unknown']], [['']], [['start', 'extra']]])('rejects %j', (args) => {
    expect(parseCommand(args)).toBeNull();
  });
});
