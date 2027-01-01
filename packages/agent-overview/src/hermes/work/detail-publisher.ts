import type { AgentWorkEntry } from '@relay/shared/domain';
import type { AgentWorkListener, SourceWorkDetail } from '../../work/agent-work-source';

const COALESCE_MS = 80;

const isEqual = (left: unknown, right: unknown): boolean =>
  left === right || JSON.stringify(left) === JSON.stringify(right);

const withoutFeed = ({ entries, updatedAt, ...rest }: SourceWorkDetail) => ({
  ...rest,
  hasEntries: entries.length > 0,
  hasMoment: updatedAt !== '',
});

const changedEntries = (
  before: readonly AgentWorkEntry[],
  after: readonly AgentWorkEntry[],
): AgentWorkEntry[] | null => {
  const isGrown = before.every(({ id }, index) => after[index]?.id === id);
  return isGrown ? after.filter((entry, index) => !isEqual(entry, before[index])) : null;
};

export class DetailPublisher {
  private sent: SourceWorkDetail | null = null;
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly read: () => SourceWorkDetail,
    private readonly listener: AgentWorkListener,
  ) {}

  schedule(): void {
    if (this.sent === null || this.timer !== null) {
      return;
    }
    this.timer = setTimeout(() => {
      this.publish();
    }, COALESCE_MS);
  }

  publish(): void {
    this.cancel();
    const detail = this.read();
    const { sent } = this;
    this.sent = detail;
    const changed =
      sent !== null && isEqual(withoutFeed(sent), withoutFeed(detail))
        ? changedEntries(sent.entries, detail.entries)
        : null;
    const isOnlyNewer = changed?.length === 0 && sent?.updatedAt !== detail.updatedAt;
    if (changed === null || isOnlyNewer) {
      this.listener({ type: 'detail', detail });
      return;
    }
    changed.forEach((entry) => {
      this.listener({ type: 'entry', entry });
    });
  }

  forget(): void {
    this.cancel();
    this.sent = null;
  }

  cancel(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
