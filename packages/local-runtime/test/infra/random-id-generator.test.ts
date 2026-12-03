import { describe, expect, it, vi } from 'vitest';
import { RandomIdGenerator } from '../../src/infra/random-id-generator';

vi.mock('node:crypto', () => ({}));

describe('RandomIdGenerator', () => {
  it('generates prefixed ids from the web crypto API', () => {
    const ids = new RandomIdGenerator();

    expect(ids.generate('account')).toMatch(/^acc_[0-9a-f]{32}$/);
    expect(ids.generate('message')).toMatch(/^msg_[0-9a-f]{32}$/);
    expect(ids.generate('taskSystemConnection')).toMatch(/^tsc_[0-9a-f]{32}$/);
  });

  it('generates unique ids', () => {
    const ids = new RandomIdGenerator();

    const generated = new Set(Array.from({ length: 1000 }, () => ids.generate('thread')));

    expect(generated.size).toBe(1000);
  });
});
