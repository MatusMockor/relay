import { coreRuntimeOf } from '../core-runtime-setting';

describe('coreRuntimeOf', () => {
  it('defaults to worker', () => {
    const warnings: string[] = [];

    expect(coreRuntimeOf(undefined, (line) => warnings.push(line))).toBe('worker');
    expect(coreRuntimeOf({}, (line) => warnings.push(line))).toBe('worker');
    expect(warnings).toEqual([]);
  });

  it('accepts in-process', () => {
    expect(coreRuntimeOf({ coreRuntime: 'in-process' })).toBe('in-process');
    expect(coreRuntimeOf({ coreRuntime: 'worker' })).toBe('worker');
  });

  it('falls back to worker for an unknown value', () => {
    const warnings: string[] = [];

    expect(coreRuntimeOf({ coreRuntime: 'thread' }, (line) => warnings.push(line))).toBe('worker');
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('thread');
  });
});
