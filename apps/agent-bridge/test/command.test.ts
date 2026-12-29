import { describe, expect, it } from 'vitest';
import { parseCommand } from '../src/cli/command';

describe('parseCommand', () => {
  it.each(['start', 'register-commands', 't3-sign-in', 'doctor'])('accepts %s', (name) => {
    expect(parseCommand([name])).toEqual({ name, allowEdits: false });
  });

  it('allows edits only for the sign-in', () => {
    expect(parseCommand(['t3-sign-in', '--allow-edits'])).toEqual({
      name: 't3-sign-in',
      allowEdits: true,
    });
    expect(parseCommand(['start', '--allow-edits'])).toBeNull();
  });

  it.each([
    [[], { tokenFile: null, acceptsAll: false }],
    [['--yes'], { tokenFile: null, acceptsAll: true }],
    [['--token-file', '/token', '--yes'], { tokenFile: '/token', acceptsAll: true }],
  ])('reads the setup options %j', (options, expected) => {
    expect(parseCommand(['setup', ...options])).toEqual({ name: 'setup', ...expected });
  });

  it.each([[['token']], [['--token', 'x']], [['--token-file']], [['--allow-edits']]])(
    'rejects the setup options %j',
    (options) => {
      expect(parseCommand(['setup', ...options])).toBeNull();
    },
  );

  it.each([[[]], [['unknown']], [['']], [['start', 'extra']], [['t3-sign-in', 'code']]])(
    'rejects %j',
    (args) => {
      expect(parseCommand(args)).toBeNull();
    },
  );
});
