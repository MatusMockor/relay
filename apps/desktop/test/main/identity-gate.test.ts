import { describe, expect, it } from 'vitest';
import { IdentityGate } from '../../src/main/discord-launch/setup/identity-gate';

const OUTDATED = 'Prihlás sa znova';

const recorder = () => {
  const steps: string[] = [];
  const step = (name: string) => async () => {
    steps.push(`${name} begins`);
    await new Promise((resolve) => setTimeout(resolve, 5));
    steps.push(`${name} ends`);
  };
  return { steps, step };
};

describe('sessions and the replacement of the identity they belong to', () => {
  it('lets a write that already began finish before the replacement', async () => {
    const gate = new IdentityGate();
    const { step, steps } = recorder();

    await Promise.all([gate.bindSession()(step('write')), gate.replace(step('replacement'))]);

    expect(steps).toEqual(['write begins', 'write ends', 'replacement begins', 'replacement ends']);
  });

  it('refuses a session that was requested before the replacement was finished', async () => {
    const gate = new IdentityGate();
    const { step, steps } = recorder();
    const before = gate.bindSession();
    const replaced = gate.replace(step('replacement'));
    const during = gate.bindSession();

    await expect(before(step('write'))).rejects.toThrow(OUTDATED);
    await expect(during(step('write'))).rejects.toThrow(OUTDATED);
    await replaced;
    await gate.bindSession()(step('later write'));

    expect(steps.filter((name) => name.endsWith('ends'))).toEqual([
      'replacement ends',
      'later write ends',
    ]);
  });

  it('keeps accepting sessions after a replacement that failed', async () => {
    const gate = new IdentityGate();
    const { step, steps } = recorder();
    const commit = gate.bindSession();

    await expect(gate.replace(() => Promise.reject(new Error('disk is full')))).rejects.toThrow(
      'disk is full',
    );
    await commit(step('write'));

    expect(steps).toContain('write ends');
  });
});
