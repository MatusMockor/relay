import type { ProblemLog } from './background-time';

type Step = () => void | Promise<void>;

export class SerialSteps {
  private tail: Promise<void> | null = null;

  constructor(private readonly log: ProblemLog) {}

  run(step: Step): void {
    if (this.tail !== null) {
      this.track(this.tail.then(step));
      return;
    }
    const result = step();
    if (result instanceof Promise) {
      this.track(result);
    }
  }

  private track(work: Promise<void>): void {
    const tail = work.catch((error: unknown) => {
      this.log(`A power step failed: ${String(error)}`);
    });
    this.tail = tail;
    void tail.then(() => {
      if (this.tail !== tail) {
        return;
      }
      this.tail = null;
    });
  }
}
