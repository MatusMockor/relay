import type { ModelReference } from '../../contract';
import type { Clock, T3Provider } from '../../ports';
import { ModelQueries } from './model-queries';
import { ProviderModels } from './provider-models';

export type SearchModels = (search: string) => Promise<T3Provider[]>;

const AT_ONCE = 6;

export class ModelSearch {
  private readonly queries = new ModelQueries();
  private readonly models: Map<string, ProviderModels>;
  private readonly checking = new Map<string, Promise<void>>();
  private exploring: Promise<void> | null = null;

  constructor(
    listed: readonly T3Provider[],
    private readonly search: SearchModels,
    private readonly clock: Clock,
  ) {
    this.models = new Map(
      listed.map((provider) => [provider.providerInstanceId, new ProviderModels(provider)]),
    );
  }

  get isSettled(): boolean {
    return this.exploring === null && this.nextQuery() === null;
  }

  get isOutdated(): boolean {
    return [...this.models.values()].some(({ isOutdated }) => isOutdated);
  }

  async run(wanted: readonly ModelReference[] = []): Promise<void> {
    const checks = this.unchecked(wanted).map((model) => this.check(model));
    this.exploring ??= this.explore().finally(() => {
      this.exploring = null;
    });
    await Promise.all([...checks, this.exploring]);
  }

  providers(current: readonly T3Provider[], wanted: readonly ModelReference[] = []): T3Provider[] {
    const now = this.now();
    return current.map(
      (provider) =>
        this.models.get(provider.providerInstanceId)?.completed(provider, wanted, now) ?? provider,
    );
  }

  private unchecked(wanted: readonly ModelReference[]): string[] {
    const now = this.now();
    const providers = [...this.models.values()];
    const due = wanted.filter((reference) =>
      providers.some((provider) => provider.needsCheck(reference, now)),
    );
    return [...new Set(due.map(({ model }) => model))];
  }

  private check(model: string): Promise<void> {
    const running =
      this.checking.get(model) ??
      this.ask(model, (provider, answer) => {
        provider.acceptCheck(model, answer, this.now());
      })
        .catch(() => undefined)
        .finally(() => this.checking.delete(model));
    this.checking.set(model, running);
    return running;
  }

  private async explore(): Promise<void> {
    await Promise.all(Array.from({ length: AT_ONCE }, () => this.work()));
  }

  private async work(): Promise<void> {
    for (let query = this.nextQuery(); query !== null; query = this.nextQuery()) {
      this.queries.begin(query);
      try {
        await this.ask(query, (provider, answer) => {
          provider.accept(answer);
        });
      } catch {
        this.queries.cancel(query);
        return;
      }
    }
  }

  private async ask(
    query: string,
    accept: (provider: ProviderModels, answer: T3Provider) => void,
  ): Promise<void> {
    for (const answer of await this.search(query)) {
      const provider = this.models.get(answer.providerInstanceId);
      if (provider !== undefined) {
        accept(provider, answer);
      }
    }
  }

  private now(): number {
    return this.clock.now().getTime();
  }

  private nextQuery(): string | null {
    const unfinished = [...this.models.values()].filter(({ isComplete }) => !isComplete);
    return unfinished.length === 0
      ? null
      : this.queries.next(unfinished.flatMap(({ texts }) => texts));
  }
}
