import { SingleFlightOAuth } from '@relay/local-runtime';
import type { VisibilityGuard } from '../visibility/visibility-guard';

export class SignInAttempts {
  private readonly flights = new SingleFlightOAuth();

  constructor(private readonly visibility: Pick<VisibilityGuard, 'during'>) {}

  run<Result>(work: (signal: AbortSignal) => Promise<Result>): Promise<Result> {
    return this.flights.run((replaced) =>
      this.visibility.during((hidden) => work(AbortSignal.any([replaced, hidden]))),
    );
  }

  cancel(): void {
    this.flights.cancel();
  }
}
