import type { IdentifyWindow, IdentifyWindowRepository } from '../discord';

const newer = (
  left: IdentifyWindow | null,
  right: IdentifyWindow | null,
): IdentifyWindow | null => {
  if (left === null || right === null) {
    return left ?? right;
  }
  if (left.startedAtMs === right.startedAtMs) {
    return left.used >= right.used ? left : right;
  }
  return left.startedAtMs > right.startedAtMs ? left : right;
};

export class SharedIdentifyWindowRepository implements IdentifyWindowRepository {
  constructor(
    private readonly shared: IdentifyWindowRepository,
    private readonly own: IdentifyWindowRepository,
  ) {}

  async find(applicationId: string): Promise<IdentifyWindow | null> {
    return newer(await this.shared.find(applicationId), await this.own.find(applicationId));
  }

  async save(applicationId: string, window: IdentifyWindow, signal: AbortSignal): Promise<void> {
    await this.shared.save(applicationId, window, signal);
    await this.own.save(applicationId, window, signal);
  }
}
