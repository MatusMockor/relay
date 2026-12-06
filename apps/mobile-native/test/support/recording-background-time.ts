import type { BackgroundBegin, BackgroundTime } from '../../src/platform/background-time';

export class RecordingBackgroundTime implements BackgroundTime {
  refuse = false;
  expireOnBegin = false;
  private readonly expiries: (() => void)[] = [];

  constructor(readonly events: string[] = []) {}

  begin(onExpired: () => void): BackgroundBegin {
    if (this.refuse) {
      this.events.push('refused');
      return 'refused';
    }
    if (this.expireOnBegin) {
      this.events.push('expired on begin');
      return 'expired';
    }
    this.events.push('begin');
    this.expiries.push(onExpired);
    return {
      end: () => {
        this.events.push('end');
      },
    };
  }

  expire(): void {
    this.expiries.at(-1)?.();
  }

  count(event: string): number {
    return this.events.filter((seen) => seen === event).length;
  }
}
