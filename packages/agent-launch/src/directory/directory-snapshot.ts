import type {
  Clock,
  T3Capabilities,
  T3CapabilitiesQuery,
  T3Client,
  T3EnvironmentLinks,
  T3Project,
  T3Provider,
} from '../ports';
import { isUsable } from './directory-mapper';
import type { ModelSearch } from './models/model-search';
import { ModelSearches } from './models/model-searches';
import { loadProjects } from './project-pages';
import { RefreshingCache } from './refreshing-cache';

const LINKS_KEY = 'links';

export class DirectorySnapshot {
  readonly projects: RefreshingCache<T3Project[]>;
  readonly capabilities: RefreshingCache<T3Capabilities>;
  private readonly links: RefreshingCache<T3EnvironmentLinks>;
  private readonly searches: ModelSearches;

  constructor(
    readonly accessToken: string,
    private readonly localEnvironmentId: string,
    client: T3Client,
    clock: Clock,
    freshForMs: number,
  ) {
    this.links = new RefreshingCache(clock, freshForMs, () => client.environmentLinks());
    this.projects = new RefreshingCache(clock, freshForMs, (environmentId) =>
      loadProjects(client, this.remote(environmentId)),
    );
    this.capabilities = new RefreshingCache(clock, freshForMs, (environmentId) =>
      client.capabilities(this.target(environmentId)),
    );
    this.searches = new ModelSearches(clock, async (environmentId, search) => {
      const found = await client.capabilities({ ...this.target(environmentId), search });
      return found.providers;
    });
  }

  modelSearch(environmentId: string, providers: readonly T3Provider[]): ModelSearch {
    return this.searches.of(environmentId, providers);
  }

  knownLinks(): T3EnvironmentLinks | null {
    return this.links.peek(LINKS_KEY);
  }

  hasFreshLinks(): boolean {
    return this.links.isFresh(LINKS_KEY);
  }

  readLinks(): Promise<T3EnvironmentLinks> {
    return this.links.read(LINKS_KEY);
  }

  async refreshEnvironment(environmentId: string): Promise<void> {
    await Promise.allSettled([
      this.projects.refresh(environmentId),
      this.refreshModels(environmentId),
    ]);
  }

  reloadProjects(environmentId: string): Promise<T3Project[]> {
    return this.projects.reload(environmentId);
  }

  refreshLinks(): Promise<T3EnvironmentLinks> {
    return this.links.refresh(LINKS_KEY);
  }

  private async refreshModels(environmentId: string): Promise<void> {
    const { providers } = await this.capabilities.refresh(environmentId);
    await this.searches.refresh(environmentId, providers.filter(isUsable));
  }

  private target(environmentId: string): T3CapabilitiesQuery {
    const remote = this.remote(environmentId);
    return remote === undefined ? {} : { environmentId: remote };
  }

  private remote(environmentId: string): string | undefined {
    return environmentId === this.localEnvironmentId ? undefined : environmentId;
  }
}
