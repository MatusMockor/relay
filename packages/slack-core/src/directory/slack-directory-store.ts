import type { ChatAccess, ChatConnectionEpoch } from '@relay/engine';
import { SlackDirectory } from './slack-directory';

const keyOf = ({ connectionId, connectedAt }: ChatConnectionEpoch): string =>
  `${connectionId} ${connectedAt}`;

export class SlackDirectoryStore {
  private readonly directories = new Map<string, SlackDirectory>();
  private readonly released = new Set<string>();

  of(access: ChatAccess): SlackDirectory {
    const key = keyOf(access);
    const directory = this.directories.get(key) ?? new SlackDirectory(access.selfMemberId);
    if (!this.released.has(key)) {
      this.directories.set(key, directory);
    }
    return directory;
  }

  release(connection: ChatConnectionEpoch): void {
    const key = keyOf(connection);
    this.released.add(key);
    this.directories.delete(key);
  }
}
