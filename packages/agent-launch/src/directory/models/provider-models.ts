import type { T3Model, T3Provider } from '../../ports';

const textOf = ({ id, label }: T3Model): string => label ?? id;

const byName = (left: T3Model, right: T3Model): number =>
  textOf(left).localeCompare(textOf(right), 'en', { numeric: true });

export class ProviderModels {
  private readonly known: Set<string>;
  private readonly ruledOut = new Set<string>();
  private readonly found: T3Model[] = [];
  private total: number;

  constructor(private readonly listed: T3Provider) {
    this.known = new Set(listed.models.map(({ id }) => id));
    this.total = this.known.size + (listed.omittedModels ?? 0);
  }

  get isComplete(): boolean {
    return this.known.size >= this.total;
  }

  get texts(): string[] {
    return [...this.listed.models, ...this.found].flatMap(({ id, label }) => [id, label ?? '']);
  }

  accept(query: string, { models, omittedModels = 0 }: T3Provider): { isCut: boolean } {
    this.total = Math.max(this.total, models.length + omittedModels);
    for (const model of models.filter(({ id }) => !this.known.has(id))) {
      this.known.add(model.id);
      this.found.push(model);
    }
    if (omittedModels === 0 && !this.known.has(query)) {
      this.ruledOut.add(query);
    }
    return { isCut: omittedModels > 0 && models.length + omittedModels < this.total };
  }

  mayOffer(model: string): boolean {
    return this.known.has(model) || (!this.isComplete && !this.ruledOut.has(model));
  }

  has(model: string): boolean {
    return this.known.has(model);
  }

  toProvider(): T3Provider {
    return {
      ...this.listed,
      models: [...this.listed.models, ...this.found.toSorted(byName)],
      omittedModels: Math.max(0, this.total - this.known.size),
    };
  }
}
