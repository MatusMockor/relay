import { RecoveryChecks, statusIn } from '../recovery-checks';
import { singleFlight } from '../single-flight';

describe('recovery checks', () => {
  it('keeps a confirmed delivery until it is forgotten for that attempt', () => {
    const checks = new RecoveryChecks();
    checks.confirm('send-1', '<sent@relay>');
    checks.begin('send-1', '<sent@relay>');

    checks.finish('send-1', '<sent@relay>', 'unknown');
    checks.forget('send-1', '<other@relay>');

    expect(statusIn(checks.snapshot(), 'send-1', '<sent@relay>')).toBe('confirmed');
    checks.forget('send-1', '<sent@relay>');
    expect(checks.snapshot().size).toBe(0);
  });

  it('keeps the answer of a newer attempt when an older lookup finishes late', () => {
    const checks = new RecoveryChecks();
    expect(checks.begin('send-1', '<old@relay>')).toBe(true);
    expect(checks.begin('send-1', '<new@relay>')).toBe(true);
    checks.finish('send-1', '<new@relay>', 'not_found');

    checks.finish('send-1', '<old@relay>', 'unknown');

    expect(statusIn(checks.snapshot(), 'send-1', '<new@relay>')).toBe('not_found');
  });

  it('ignores an older lookup that finishes while a newer one runs', () => {
    const checks = new RecoveryChecks();
    checks.begin('send-1', '<old@relay>');
    checks.begin('send-1', '<new@relay>');

    checks.finish('send-1', '<old@relay>', 'unknown');

    expect(checks.snapshot().size).toBe(0);
    expect(checks.begin('send-1', '<new@relay>')).toBe(false);
    checks.finish('send-1', '<new@relay>', 'unknown');
    expect(statusIn(checks.snapshot(), 'send-1', '<new@relay>')).toBe('unknown');
  });

  it('drops the answer and the running check of a discarded send', () => {
    const checks = new RecoveryChecks();
    checks.confirm('send-1', '<sent@relay>');
    checks.begin('send-2', '<late@relay>');

    checks.drop('send-1');
    checks.drop('send-2');
    checks.finish('send-2', '<late@relay>', 'unknown');

    expect(checks.snapshot().size).toBe(0);
  });

  it('lets a finished attempt be checked again', () => {
    const checks = new RecoveryChecks();
    checks.begin('send-1', '<a@relay>');
    expect(checks.begin('send-1', '<a@relay>')).toBe(false);

    checks.finish('send-1', '<a@relay>', 'unknown');

    expect(checks.begin('send-1', '<a@relay>')).toBe(true);
  });
});

describe('single flight', () => {
  it('runs one pass at a time and starts a new one after it settles', async () => {
    let runs = 0;
    let release = (): void => undefined;
    const recover = singleFlight(() => {
      runs += 1;
      return new Promise<void>((resolve) => {
        release = resolve;
      });
    });

    const first = recover();
    const second = recover();
    expect(second).toBe(first);
    expect(runs).toBe(1);
    release();
    await first;

    void recover();
    expect(runs).toBe(2);
    release();
  });
});
