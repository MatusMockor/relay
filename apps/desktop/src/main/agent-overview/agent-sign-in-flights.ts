import { SingleFlightOAuth } from '@relay/local-runtime';
import type { SignInAgentSource } from '@relay/shared/domain';

export class AgentSignInFlights {
  private readonly bySource: Readonly<Record<SignInAgentSource, SingleFlightOAuth>> = {
    t3: new SingleFlightOAuth(),
    hermes: new SingleFlightOAuth(),
  };

  run<Result>(
    source: SignInAgentSource,
    work: (signal: AbortSignal) => Promise<Result>,
  ): Promise<Result> {
    return this.bySource[source].run(work);
  }

  cancel(source: SignInAgentSource): void {
    this.bySource[source].cancel();
  }

  async shutdown(): Promise<void> {
    await Promise.all(Object.values(this.bySource).map((flight) => flight.shutdown()));
  }
}
