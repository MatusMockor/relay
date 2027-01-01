import type { AgentWorkEntry } from '@relay/shared/domain';
import { entryOf, groupsOf, type WorkGroup, type WorkItem } from './work-items';

interface Known {
  readonly group: WorkGroup;
  readonly entry: AgentWorkEntry;
}

const isSameValue = (left: unknown, right: unknown): boolean =>
  left === right ||
  (Array.isArray(left) &&
    Array.isArray(right) &&
    left.length === right.length &&
    left.every((value, index) => value === right[index]));

const isSameItem = (left: WorkItem, right: WorkItem | undefined): boolean => {
  if (left === right) {
    return true;
  }
  const other = new Map(Object.entries(right ?? {}));
  return (
    right !== undefined &&
    Object.entries(left).every(([name, value]) => isSameValue(value, other.get(name)))
  );
};

const isSameGroup = (left: WorkGroup, right: WorkGroup): boolean =>
  left.length === right.length && left.every((item, index) => isSameItem(item, right[index]));

export class EntryFeed {
  private known = new Map<string, Known>();

  read(items: readonly WorkItem[]): AgentWorkEntry[] {
    const current = new Map<string, Known>();
    const entries = groupsOf(items).map((group) => {
      const [{ id }] = group;
      const before = this.known.get(id);
      const known =
        before !== undefined && isSameGroup(before.group, group)
          ? before
          : { group, entry: entryOf(group) };
      current.set(id, known);
      return known.entry;
    });
    this.known = current;
    return entries;
  }
}
