import type { AgentWorkWrite } from '@relay/shared/domain';
import { HermesRefusal, HermesUnsent } from './hermes-work-errors';

const REMEMBERED = 200;

export const uncertain = (message: string): { status: 'uncertain'; message: string } => ({
  status: 'uncertain',
  message,
});

const isDefinite = (error: unknown): boolean =>
  error instanceof HermesUnsent || (error instanceof HermesRefusal && !error.isUnexplained);

export const confirmed = async <Value>(
  write: () => Promise<Value>,
  message: string,
): Promise<AgentWorkWrite<Value>> => {
  try {
    return { status: 'done', value: await write() };
  } catch (error) {
    if (isDefinite(error)) {
      throw error;
    }
    return uncertain(message);
  }
};

export class UnconfirmedWrites {
  private readonly keys = new Set<string>();

  has(key: string): boolean {
    return this.keys.has(key);
  }

  async confirm<Value>(
    key: string,
    write: () => Promise<Value>,
    message: string,
  ): Promise<AgentWorkWrite<Value>> {
    const outcome = await confirmed(write, message);
    this.keys.delete(key);
    if (outcome.status === 'uncertain') {
      this.remember(key);
    }
    return outcome;
  }

  private remember(key: string): void {
    this.keys.add(key);
    const [oldest] = this.keys;
    if (this.keys.size > REMEMBERED && oldest !== undefined) {
      this.keys.delete(oldest);
    }
  }
}
