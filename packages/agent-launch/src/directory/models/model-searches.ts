import type { Clock, T3Provider } from '../../ports';
import { ModelSearch } from './model-search';

const RECHECK_AFTER_MS = 60 * 60 * 1000;

export type SearchMachine = (environmentId: string, search: string) => Promise<T3Provider[]>;

const signatureOf = (providers: readonly T3Provider[]): string =>
  JSON.stringify(
    providers.map(({ providerInstanceId, driverKind, models, omittedModels }) => [
      providerInstanceId,
      driverKind,
      models.map(({ id }) => id),
      omittedModels ?? 0,
    ]),
  );

interface Entry {
  signature: string;
  startedAt: number;
  current: ModelSearch;
  recheck: ModelSearch | null;
}

export class ModelSearches {
  private readonly entries = new Map<string, Entry>();

  constructor(
    private readonly clock: Clock,
    private readonly search: SearchMachine,
  ) {}

  of(environmentId: string, providers: readonly T3Provider[]): ModelSearch {
    return this.entry(environmentId, providers).current;
  }

  async refresh(environmentId: string, providers: readonly T3Provider[]): Promise<void> {
    const entry = this.entry(environmentId, providers);
    await entry.current.run();
    const isDue = entry.current.isOutdated || this.now() - entry.startedAt >= RECHECK_AFTER_MS;
    if (!entry.current.isSettled || !isDue) {
      return;
    }
    entry.recheck ??= this.start(environmentId, providers);
    const { recheck } = entry;
    await recheck.run();
    if (recheck.isSettled && this.entries.get(environmentId) === entry) {
      this.entries.set(environmentId, {
        signature: entry.signature,
        startedAt: this.now(),
        current: recheck,
        recheck: null,
      });
    }
  }

  private entry(environmentId: string, providers: readonly T3Provider[]): Entry {
    const signature = signatureOf(providers);
    const known = this.entries.get(environmentId);
    if (known?.signature === signature) {
      return known;
    }
    const entry: Entry = {
      signature,
      startedAt: this.now(),
      current: this.start(environmentId, providers),
      recheck: null,
    };
    this.entries.set(environmentId, entry);
    return entry;
  }

  private start(environmentId: string, providers: readonly T3Provider[]): ModelSearch {
    return new ModelSearch(providers, (text) => this.search(environmentId, text), this.clock);
  }

  private now(): number {
    return this.clock.now().getTime();
  }
}
