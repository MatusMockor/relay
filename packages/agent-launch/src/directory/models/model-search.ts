import type { ModelReference } from '../../contract';
import type { T3Provider } from '../../ports';
import { ModelQueries } from './model-queries';
import { ProviderModels } from './provider-models';

export type SearchModels = (search: string) => Promise<T3Provider[]>;

const AT_ONCE = 6;
const SEARCHES_PER_RUN = 60;
const SEARCHES_PER_LIST = 400;

export const signatureOf = (providers: readonly T3Provider[]): string =>
  JSON.stringify(
    providers.map(({ providerInstanceId, models, omittedModels }) => [
      providerInstanceId,
      models,
      omittedModels ?? 0,
    ]),
  );

export class ModelSearch {
  private readonly queries = new ModelQueries();
  private readonly models: Map<string, ProviderModels>;
  private searchesLeft = SEARCHES_PER_LIST;
  private running: Promise<void> | null = null;

  constructor(
    private readonly listed: readonly T3Provider[],
    private readonly search: SearchModels,
  ) {
    this.models = new Map(
      listed.map((provider) => [provider.providerInstanceId, new ProviderModels(provider)]),
    );
    this.learnWords();
  }

  get isSettled(): boolean {
    return this.isComplete() || this.searchesLeft <= 0 || this.queries.isEmpty;
  }

  run(wanted: readonly ModelReference[] = []): Promise<void> {
    this.queries.want(this.unknown(wanted));
    this.running ??= this.explore().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  providers(wanted: readonly ModelReference[] = []): T3Provider[] {
    return this.listed.map((listed) => {
      const provider = this.models.get(listed.providerInstanceId)?.toProvider() ?? listed;
      const unconfirmed = wanted.filter((reference) => this.isUnconfirmed(listed, reference));
      const ids = new Set(unconfirmed.map(({ model }) => model));
      return { ...provider, models: [...provider.models, ...[...ids].map((id) => ({ id }))] };
    });
  }

  private isUnconfirmed(provider: T3Provider, wanted: ModelReference): boolean {
    const { providerInstanceId, driverKind } = provider;
    const models = this.models.get(providerInstanceId);
    const isSameProvider =
      providerInstanceId === wanted.instanceId || driverKind === wanted.driverKind;
    return (
      isSameProvider &&
      models !== undefined &&
      !models.has(wanted.model) &&
      models.mayOffer(wanted.model)
    );
  }

  private unknown(wanted: readonly ModelReference[]): string[] {
    return wanted
      .filter((reference) =>
        this.listed.some((provider) => this.isUnconfirmed(provider, reference)),
      )
      .map(({ model }) => model);
  }

  private async explore(): Promise<void> {
    const left = { searches: SEARCHES_PER_RUN };
    const workers = Array.from({ length: AT_ONCE }, () => this.work(left));
    await Promise.all(workers);
  }

  private async work(left: { searches: number }): Promise<void> {
    while (left.searches > 0 && this.searchesLeft > 0 && !this.isComplete()) {
      const query = this.queries.next();
      if (query === null) {
        return;
      }
      left.searches -= 1;
      this.searchesLeft -= 1;
      const isAnswered = await this.ask(query);
      if (!isAnswered) {
        left.searches = 0;
      }
    }
  }

  private isComplete(): boolean {
    return [...this.models.values()].every(({ isComplete }) => isComplete);
  }

  private async ask(query: string): Promise<boolean> {
    try {
      this.accept(query, await this.search(query));
      return true;
    } catch {
      this.queries.putBack(query);
      return false;
    }
  }

  private accept(query: string, answers: readonly T3Provider[]): void {
    const isCut = answers.map(
      (answer) => this.models.get(answer.providerInstanceId)?.accept(query, answer).isCut,
    );
    if (isCut.includes(true)) {
      this.queries.refine(query);
    }
    this.learnWords();
  }

  private learnWords(): void {
    const unfinished = [...this.models.values()].filter(({ isComplete }) => !isComplete);
    this.queries.learn(unfinished.flatMap(({ texts }) => texts));
  }
}
