import { ForbiddenError } from '@relay/engine';
import type { DeviceSettingsStore } from '@relay/local-runtime';
import type { SourceVisibility } from '@relay/shared/domain';

export type HiddenReason = (settings: SourceVisibility) => string | null;

interface VisiblePeriod {
  readonly hidden: AbortSignal;
  readonly close: () => void;
}

export class VisibilityGuard {
  constructor(
    private readonly settings: Pick<DeviceSettingsStore, 'get' | 'onChange'>,
    private readonly hiddenReason: HiddenReason,
  ) {}

  async assertVisible(): Promise<void> {
    const reason = this.hiddenReason(await this.settings.get());
    if (reason !== null) {
      throw new ForbiddenError(reason);
    }
  }

  async during<Result>(work: (hidden: AbortSignal) => Promise<Result>): Promise<Result> {
    const period = this.watch();
    try {
      await this.assertVisible();
      return await work(period.hidden);
    } finally {
      period.close();
    }
  }

  async *stream<Event>(
    signal: AbortSignal,
    open: (signal: AbortSignal) => AsyncIterable<Event>,
  ): AsyncGenerator<Event> {
    const period = this.watch();
    try {
      await this.assertVisible();
      yield* open(AbortSignal.any([signal, period.hidden]));
    } finally {
      period.close();
    }
  }

  private watch(): VisiblePeriod {
    const hidden = new AbortController();
    const close = this.settings.onChange((settings) => {
      if (this.hiddenReason(settings) !== null) {
        hidden.abort();
      }
    });
    return { hidden: hidden.signal, close };
  }
}
