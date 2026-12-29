import type { AiModelCatalog, AiModelCatalogRepository, Clock, Logger } from '@relay/engine';
import { type AiRunnerKind, type AiRunnerModels, findAiModel } from '@relay/shared/domain';
import type { CliDetector } from '../detection/cli-detector';
import type { CliModelSource } from './cli-model-source';

const FRESH_FOR_MS = 60 * 60_000;
const RETRY_AFTER_MS = 60_000;

export interface CachedAiModelCatalogDeps {
  readonly detector: Pick<CliDetector, 'locate'>;
  readonly sources: readonly CliModelSource[];
  readonly repository: AiModelCatalogRepository | null;
  readonly clock: Clock;
  readonly logger: Logger | null;
}

export class CachedAiModelCatalog implements AiModelCatalog {
  private readonly entries = new Map<AiRunnerKind, AiRunnerModels>();
  private readonly attempts = new Map<AiRunnerKind, number>();
  private readonly flights = new Map<AiRunnerKind, Promise<boolean>>();
  private restored: Promise<void> | null = null;

  constructor(private readonly deps: CachedAiModelCatalogDeps) {}

  async list(): Promise<AiRunnerModels[]> {
    await this.restore();
    const due = this.deps.sources.filter((source) => this.isDue(source.runner));
    const refreshes = due.map((source) => ({
      known: this.entries.has(source.runner),
      done: this.refreshRunner(source),
    }));
    await Promise.all(refreshes.filter(({ known }) => !known).map(({ done }) => done));
    return this.snapshot();
  }

  async refresh(): Promise<AiRunnerModels[]> {
    await this.restore();
    await Promise.all(this.deps.sources.map((source) => this.refreshRunner(source)));
    return this.snapshot();
  }

  async offers(runner: AiRunnerKind, modelId: string): Promise<boolean> {
    await this.restore();
    if (this.lists(runner, modelId)) {
      return true;
    }
    return !(await this.confirm(runner)) || this.lists(runner, modelId);
  }

  private lists(runner: AiRunnerKind, modelId: string): boolean {
    return findAiModel([...this.entries.values()], runner, modelId) !== null;
  }

  private confirm(runner: AiRunnerKind): Promise<boolean> {
    if (this.refreshedWithin(runner, RETRY_AFTER_MS)) {
      return Promise.resolve(true);
    }
    if (!this.flights.has(runner) && this.triedRecently(runner)) {
      return Promise.resolve(false);
    }
    const source = this.deps.sources.find((candidate) => candidate.runner === runner);
    return source === undefined ? Promise.resolve(false) : this.refreshRunner(source);
  }

  private isDue(runner: AiRunnerKind): boolean {
    if (this.flights.has(runner)) {
      return true;
    }
    return !this.triedRecently(runner) && !this.refreshedWithin(runner, FRESH_FOR_MS);
  }

  private triedRecently(runner: AiRunnerKind): boolean {
    const attempt = this.attempts.get(runner);
    return attempt !== undefined && this.isWithin(attempt, RETRY_AFTER_MS);
  }

  private refreshedWithin(runner: AiRunnerKind, windowMs: number): boolean {
    const refreshedAt = this.entries.get(runner)?.refreshedAt ?? null;
    return refreshedAt !== null && this.isWithin(Date.parse(refreshedAt), windowMs);
  }

  private isWithin(since: number, windowMs: number): boolean {
    const age = this.deps.clock.now().getTime() - since;
    return age >= 0 && age < windowMs;
  }

  private refreshRunner(source: CliModelSource): Promise<boolean> {
    const running = this.flights.get(source.runner);
    if (running !== undefined) {
      return running;
    }
    this.attempts.set(source.runner, this.deps.clock.now().getTime());
    const flight = this.fetch(source)
      .catch((error: unknown) => {
        this.warn('Could not refresh the AI models', source.runner, error);
        return false;
      })
      .finally(() => {
        this.flights.delete(source.runner);
      });
    this.flights.set(source.runner, flight);
    return flight;
  }

  private async fetch(source: CliModelSource): Promise<boolean> {
    const executable = await this.deps.detector.locate(source.runner);
    if (executable === null) {
      return false;
    }
    const models = await source.list(executable);
    if (models.length === 0) {
      return false;
    }
    const refreshedAt = this.deps.clock.now().toISOString();
    this.entries.set(source.runner, { runner: source.runner, models, refreshedAt });
    await this.deps.repository?.save([...this.entries.values()]).catch((error: unknown) => {
      this.warn('Could not store the AI models', source.runner, error);
    });
    return true;
  }

  private restore(): Promise<void> {
    this.restored ??= this.load();
    return this.restored;
  }

  private async load(): Promise<void> {
    const stored = (await this.deps.repository?.load().catch(() => [])) ?? [];
    stored
      .filter((entry) => entry.models.length > 0)
      .forEach((entry) => {
        this.entries.set(entry.runner, entry);
      });
  }

  private snapshot(): AiRunnerModels[] {
    return this.deps.sources.map(
      ({ runner }) => this.entries.get(runner) ?? { runner, models: [], refreshedAt: null },
    );
  }

  private warn(message: string, runner: AiRunnerKind, error: unknown): void {
    this.deps.logger?.warn(message, {
      runner,
      error: error instanceof Error ? error.message : 'unknown',
    });
  }
}
