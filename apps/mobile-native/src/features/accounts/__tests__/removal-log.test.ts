import { demoIds } from '@relay/client/demo';
import { RemovalLog } from '../removal-log';

const A = demoIds.account('efa');
const B = demoIds.account('os');

describe('removal log', () => {
  it('filters only accounts removed after a call began', () => {
    const log = new RemovalLog();
    const before = log.begin();

    log.remove(B);
    const after = log.begin();

    expect([...before.removedSince()]).toEqual([B]);
    expect([...after.removedSince()]).toEqual([]);
  });

  it('answers the removals made while the call ran, not when it began', () => {
    const log = new RemovalLog();
    const ticket = log.begin();
    expect([...ticket.removedSince()]).toEqual([]);

    log.remove(A);
    log.remove(B);

    expect([...ticket.removedSince()]).toEqual([A, B]);
  });

  it('keeps a removal until every older call settled', () => {
    const log = new RemovalLog();
    const first = log.begin();
    const second = log.begin();
    log.remove(B);

    first.settle();

    expect([...log.pending()]).toEqual([B]);
    expect([...second.removedSince()]).toEqual([B]);
  });

  it('prunes a removal once the older calls settled', () => {
    const log = new RemovalLog();
    const first = log.begin();
    const second = log.begin();
    log.remove(B);

    first.settle();
    second.settle();

    expect([...log.pending()]).toEqual([]);
  });

  it('keeps nothing when no call is running', () => {
    const log = new RemovalLog();

    log.remove(B);

    expect([...log.pending()]).toEqual([]);
  });

  it('settles a ticket only once', () => {
    const log = new RemovalLog();
    const first = log.begin();
    const second = log.begin();
    log.remove(A);
    first.settle();
    first.settle();
    const third = log.begin();
    log.remove(B);

    second.settle();

    expect([...log.pending()]).toEqual([B]);
    expect([...third.removedSince()]).toEqual([B]);
  });

  it('remembers every account removed in the session after the calls settled', () => {
    const log = new RemovalLog();
    const ticket = log.begin();
    log.remove(A);
    ticket.settle();
    log.remove(B);

    expect([...log.pending()]).toEqual([]);
    expect([...log.removedInSession()]).toEqual([A, B]);
  });

  it('tells its listeners about a removal', () => {
    const log = new RemovalLog();
    const seen: number[] = [];
    const stop = log.subscribe(() => {
      seen.push(log.removedInSession().size);
    });
    const before = log.removedInSession();

    log.remove(A);
    stop();
    log.remove(B);

    expect(seen).toEqual([1]);
    expect(log.removedInSession()).not.toBe(before);
  });
});
