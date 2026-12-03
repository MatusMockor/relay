export interface BundledJournalEntry {
  readonly idx: number;
  readonly version?: string;
  readonly when: number;
  readonly tag: string;
  readonly breakpoints: boolean;
}

export interface BundledMigrations {
  readonly journal: {
    readonly version?: string;
    readonly dialect?: string;
    readonly entries: readonly BundledJournalEntry[];
  };
  readonly migrations: Readonly<Record<string, string>>;
}

export interface BundledMigrationMeta {
  readonly sql: string[];
  readonly bps: boolean;
  readonly folderMillis: number;
  readonly hash: string;
}

const STATEMENT_BREAKPOINT = '--> statement-breakpoint';

const migrationKey = (entry: BundledJournalEntry): string =>
  `m${String(entry.idx).padStart(4, '0')}`;

const toMeta = (bundle: BundledMigrations, entry: BundledJournalEntry): BundledMigrationMeta => {
  const query = bundle.migrations[migrationKey(entry)];
  if (query === undefined) {
    throw new Error(`Missing migration: ${entry.tag}`);
  }
  return {
    sql: query.split(STATEMENT_BREAKPOINT),
    bps: entry.breakpoints,
    folderMillis: entry.when,
    hash: '',
  };
};

export const readBundledMigrations = (bundle: BundledMigrations): BundledMigrationMeta[] =>
  bundle.journal.entries.map((entry) => toMeta(bundle, entry));
