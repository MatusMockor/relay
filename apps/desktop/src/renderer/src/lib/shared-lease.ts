export type StartLease = (onClosed: () => void) => () => void;

export type HoldLease = (owner: object, start: StartLease) => () => void;

interface Lease {
  holders: number;
  stop: () => void;
}

export const createSharedLease = (): HoldLease => {
  const leases = new WeakMap<object, Lease>();
  const forget = (owner: object, lease: Lease): void => {
    if (leases.get(owner) === lease) {
      leases.delete(owner);
    }
  };
  const open = (owner: object, start: StartLease): Lease => {
    const lease: Lease = { holders: 0, stop: () => undefined };
    leases.set(owner, lease);
    lease.stop = start(() => {
      forget(owner, lease);
    });
    return lease;
  };
  return (owner, start) => {
    const lease = leases.get(owner) ?? open(owner, start);
    lease.holders += 1;
    return () => {
      lease.holders -= 1;
      if (lease.holders > 0) {
        return;
      }
      forget(owner, lease);
      lease.stop();
    };
  };
};
