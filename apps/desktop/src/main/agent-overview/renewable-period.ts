export class RenewablePeriod {
  private controller = new AbortController();

  get signal(): AbortSignal {
    return this.controller.signal;
  }

  end(): void {
    this.controller.abort();
    this.controller = new AbortController();
  }
}
