import { agentWorkKeyOf, type HermesWorkRef } from '@relay/shared/domain';

export class OwnerActs {
  private readonly keys = new Set<string>();

  note(ref: HermesWorkRef): void {
    this.keys.add(agentWorkKeyOf(ref));
  }

  take(ref: HermesWorkRef): boolean {
    return this.keys.delete(agentWorkKeyOf(ref));
  }
}
