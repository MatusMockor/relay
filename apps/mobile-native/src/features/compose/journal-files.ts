export const JOURNAL_FOLDER = 'pending-sends';

export interface JournalFiles {
  list(): Promise<readonly string[]>;
  read(id: string): Promise<string | null>;
  writeAtomically(id: string, text: string): Promise<void>;
  remove(id: string): Promise<void>;
  latestVersion(id: string): Promise<number | null>;
  removeVersionsUpTo(id: string, version: number): Promise<void>;
  setAside(id: string): Promise<void>;
  setAsideIds(): Promise<readonly string[]>;
  discardSetAside(id: string): Promise<void>;
}

export interface JournalFolder {
  names(): Promise<readonly string[]>;
  readText(name: string): Promise<string | null>;
  writeText(name: string, text: string): Promise<void>;
  renameNew(from: string, to: string): Promise<void>;
  delete(name: string): Promise<void>;
}

interface EntryVersion {
  readonly id: string;
  readonly version: number;
  readonly name: string;
}

const VERSION_NAME = /^([A-Za-z0-9-]+)\.(\d+)\.json$/;
const UNREADABLE_NAME = /^([A-Za-z0-9-]+)\.(\d+)\.unreadable\.json$/;

const matchOf = (pattern: RegExp, name: string): EntryVersion | null => {
  const [, id, version] = pattern.exec(name) ?? [];
  if (id === undefined || version === undefined) {
    return null;
  }
  return { id, version: Number(version), name };
};

const versionOf = (name: string): EntryVersion | null => matchOf(VERSION_NAME, name);

const setAsideOf = (name: string): EntryVersion | null => matchOf(UNREADABLE_NAME, name);

const idsOf = (versions: readonly (EntryVersion | null)[]): readonly string[] => [
  ...new Set(versions.flatMap((version) => (version === null ? [] : [version.id]))),
];

const versionName = (id: string, version: number): string => `${id}.${String(version)}.json`;

const temporaryName = (id: string): string => `${id}.tmp`;

const unreadableName = ({ id, version }: EntryVersion): string =>
  `${id}.${String(version)}.unreadable.json`;

export class VersionedJournalFiles implements JournalFiles {
  constructor(private readonly folder: JournalFolder) {}

  async list(): Promise<readonly string[]> {
    return idsOf((await this.folder.names()).map(versionOf));
  }

  async setAsideIds(): Promise<readonly string[]> {
    return idsOf((await this.folder.names()).map(setAsideOf));
  }

  async discardSetAside(id: string): Promise<void> {
    for (const name of await this.folder.names()) {
      if (setAsideOf(name)?.id !== id) {
        continue;
      }
      await this.folder.delete(name);
    }
  }

  async read(id: string): Promise<string | null> {
    const latest = (await this.versionsOf(id)).at(-1);
    return latest === undefined ? null : this.folder.readText(latest.name);
  }

  async writeAtomically(id: string, text: string): Promise<void> {
    const earlier = await this.versionsOf(id);
    const next = (earlier.at(-1)?.version ?? 0) + 1;
    await this.folder.writeText(temporaryName(id), text);
    await this.folder.renameNew(temporaryName(id), versionName(id, next));
    await this.deleteQuietly(earlier.map(({ name }) => name));
  }

  async remove(id: string): Promise<void> {
    for (const { name } of await this.versionsOf(id)) {
      await this.folder.delete(name);
    }
  }

  async latestVersion(id: string): Promise<number | null> {
    return (await this.versionsOf(id)).at(-1)?.version ?? null;
  }

  async removeVersionsUpTo(id: string, version: number): Promise<void> {
    const retained = (await this.versionsOf(id)).filter((entry) => entry.version <= version);
    for (const { name } of retained) {
      await this.folder.delete(name);
    }
  }

  async setAside(id: string): Promise<void> {
    for (const version of await this.versionsOf(id)) {
      await this.folder.renameNew(version.name, unreadableName(version));
    }
  }

  private async versionsOf(id: string): Promise<readonly EntryVersion[]> {
    return (await this.folder.names())
      .map(versionOf)
      .filter((version): version is EntryVersion => version?.id === id)
      .sort((a, b) => a.version - b.version);
  }

  private async deleteQuietly(names: readonly string[]): Promise<void> {
    for (const name of names) {
      await this.folder.delete(name).catch(() => undefined);
    }
  }
}
