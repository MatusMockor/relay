import type { SourceWorkDetail } from '../../work/agent-work-source';

export class UnsettledAttempts {
  private readonly messages = new Map<string, string>();

  add(failedRunId: string, message: string): void {
    this.messages.set(failedRunId, message);
  }

  messageOf(failedRunId: string): string | null {
    return this.messages.get(failedRunId) ?? null;
  }

  withoutOffer(detail: SourceWorkDetail): SourceWorkDetail {
    const isUnsettled = this.messages.has(detail.retry?.key ?? '');
    return isUnsettled ? { ...detail, retry: null } : detail;
  }
}
