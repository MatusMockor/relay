import { AgentSourceError, type AgentWorkSource } from '@relay/agent-overview';
import type { AgentWorkSourceKind } from '@relay/shared/domain';
import { RenewablePeriod } from '../agent-overview/renewable-period';

export interface OpenedWorkSource<Kind extends AgentWorkSourceKind = AgentWorkSourceKind> {
  readonly source: AgentWorkSource<Kind>;
  readonly lifetime: AbortSignal;
  readonly identity: string;
}

export interface WorkSourceRecipe<Kind extends AgentWorkSourceKind> {
  readonly fingerprint: string;
  readonly identity: string;
  create(lifetime: AbortSignal): AgentWorkSource<Kind>;
}

interface Current<Kind extends AgentWorkSourceKind> {
  readonly source: AgentWorkSource<Kind>;
  readonly fingerprint: string;
}

export class WorkSourceSlot<Kind extends AgentWorkSourceKind> {
  private readonly period = new RenewablePeriod();
  private current: Current<Kind> | null = null;

  constructor(private readonly recipe: () => Promise<WorkSourceRecipe<Kind> | null>) {}

  get lifetime(): AbortSignal {
    return this.period.signal;
  }

  async identity(): Promise<string | null> {
    return (await this.recipe())?.identity ?? null;
  }

  async open(): Promise<OpenedWorkSource<Kind>> {
    const asked = this.lifetime;
    const recipe = await this.recipe();
    if (asked.aborted) {
      return this.open();
    }
    if (this.current !== null && this.current.fingerprint !== recipe?.fingerprint) {
      this.end();
    }
    if (recipe === null) {
      throw new AgentSourceError('notConfigured', 'Zdroj nie je nastavený.');
    }
    const { lifetime } = this;
    this.current ??= { source: recipe.create(lifetime), fingerprint: recipe.fingerprint };
    return { source: this.current.source, lifetime, identity: recipe.identity };
  }

  end(): void {
    this.current = null;
    this.period.end();
  }
}
