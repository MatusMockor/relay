import type {
  Clock,
  T3Capabilities,
  T3CapabilitiesQuery,
  T3Client,
  T3EnvironmentLinks,
  T3Project,
} from '../ports';
import { isUsable } from './directory-mapper';
import { ModelSearch, signatureOf } from './models/model-search';
import { loadProjects } from './project-pages';
import { RefreshingCache } from './refreshing-cache';

const LINKS_KEY = 'links';

export class DirectorySnapshot {
  readonly projects: RefreshingCache<T3Project[]>;
  readonly capabilities: RefreshingCache<T3Capabilities>;
  private readonly links: RefreshingCache<T3EnvironmentLinks>;
  private readonly searches = new Map<string, { signature: string; search: ModelSearch }>();

  constructor(
    readonly accessToken: string,
    private readonly localEnvironmentId: string,
    private readonly client: T3Client,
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
  }

  modelSearch(environmentId: string, { providers }: T3Capabilities): ModelSearch {
    const usable = providers.filter(isUsable);
    const signature = signatureOf(usable);
    const known = this.searches.get(environmentId);
    if (known?.signature === signature) {
      return known.search;
    }
    const search = new ModelSearch(usable, async (text) => {
      const found = await this.client.capabilities({ ...this.target(environmentId), search: text });
      return found.providers;
    });
    this.searches.set(environmentId, { signature, search });
    return search;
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
    const capabilities = await this.capabilities.refresh(environmentId);
    await this.modelSearch(environmentId, capabilities).run();
  }

  private target(environmentId: string): T3CapabilitiesQuery {
    const remote = this.remote(environmentId);
    return remote === undefined ? {} : { environmentId: remote };
  }

  private remote(environmentId: string): string | undefined {
    return environmentId === this.localEnvironmentId ? undefined : environmentId;
  }
}
