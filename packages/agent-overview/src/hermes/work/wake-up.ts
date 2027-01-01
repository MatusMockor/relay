export class WakeUp {
  private isRaised = false;
  private ring: () => void = () => undefined;

  raise(): void {
    this.isRaised = true;
    this.ring();
  }

  async wait(ms: number): Promise<void> {
    if (!this.isRaised) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, ms);
        this.ring = () => {
          clearTimeout(timer);
          resolve();
        };
      });
    }
    this.isRaised = false;
    this.ring = () => undefined;
  }
}
