import type { ModelReference } from '../../contract';
import type { T3Model, T3Provider } from '../../ports';

const CHECK_AGAIN_AFTER_MS = 60 * 1000;

interface Check {
  at: number;
  isMissing: boolean;
}

const textOf = ({ id, label }: T3Model): string => label ?? id;

const byName = (left: T3Model, right: T3Model): number =>
  textOf(left).localeCompare(textOf(right), 'en', { numeric: true });

export class ProviderModels {
  private readonly known: Set<string>;
  private readonly found: T3Model[] = [];
  private readonly checks = new Map<string, Check>();
  private hasOutdatedModels = false;

  constructor(private readonly listed: T3Provider) {
    this.known = new Set(listed.models.map(({ id }) => id));
  }

  get isComplete(): boolean {
    return this.known.size >= this.listed.models.length + this.omitted;
  }

  get isOutdated(): boolean {
    return this.hasOutdatedModels;
  }

  get texts(): string[] {
    return [...this.listed.models, ...this.found].flatMap(({ id, label }) => [id, label ?? '']);
  }

  accept({ models }: T3Provider): void {
    for (const model of models.filter(({ id }) => !this.known.has(id))) {
      this.known.add(model.id);
      this.found.push(model);
    }
  }

  acceptCheck(model: string, answer: T3Provider, at: number): void {
    const isReplaced = this.isComplete && answer.models.some(({ id }) => !this.known.has(id));
    this.hasOutdatedModels ||= isReplaced;
    this.accept(answer);
    this.checks.set(model, { at, isMissing: (answer.omittedModels ?? 0) === 0 });
  }

  needsCheck(wanted: ModelReference, now: number): boolean {
    return this.isUnknown(wanted) && this.recentCheck(wanted.model, now) === null;
  }

  completed(current: T3Provider, wanted: readonly ModelReference[], now: number): T3Provider {
    const unconfirmed = wanted
      .filter((reference) => this.isUnknown(reference))
      .filter(({ model }) => this.recentCheck(model, now)?.isMissing !== true)
      .map(({ model }) => model);
    const placeholders = [...new Set(unconfirmed)].map((id) => ({ id }));
    return {
      ...current,
      models: [...current.models, ...this.found.toSorted(byName), ...placeholders],
    };
  }

  private recentCheck(model: string, now: number): Check | null {
    const check = this.checks.get(model);
    return check !== undefined && now - check.at < CHECK_AGAIN_AFTER_MS ? check : null;
  }

  private get omitted(): number {
    return this.listed.omittedModels ?? 0;
  }

  private isUnknown({ instanceId, driverKind, model }: ModelReference): boolean {
    const isSameProvider =
      this.listed.providerInstanceId === instanceId || this.listed.driverKind === driverKind;
    return isSameProvider && this.omitted > 0 && !this.known.has(model);
  }
}
