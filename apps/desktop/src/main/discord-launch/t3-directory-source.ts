import type { Clock } from '@relay/agent-launch';
import type { AgentDirectorySource } from '../launcher/launcher-models';
import { createT3Access, type T3Access } from '../launcher/t3/t3-access';
import type { T3ConnectionStore } from '../launcher/t3/t3-connection-store';

export const DISCORD_CLIENT_NAME = 'relay-discord';

export class T3DirectorySource implements AgentDirectorySource {
  private known: { readonly mcpUrl: string; readonly access: T3Access } | null = null;

  constructor(
    private readonly connections: T3ConnectionStore,
    private readonly clock: Clock,
  ) {}

  async current(): Promise<T3Access | null> {
    const connection = await this.connections.load();
    if (connection === null) {
      return null;
    }
    const { mcpUrl } = connection;
    if (this.known?.mcpUrl !== mcpUrl) {
      const { clock, connections } = this;
      this.known = {
        mcpUrl,
        access: createT3Access({ mcpUrl, connections, clock, clientName: DISCORD_CLIENT_NAME }),
      };
    }
    return this.known.access;
  }
}
