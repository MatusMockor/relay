import {
  type ApplicationInspector,
  type BridgeConfig,
  type InspectedApplication,
  SaveSettings,
  type SettingsChange,
} from '@relay/discord-bridge';
import { ConflictError, ValidationError } from '@relay/engine';
import type {
  DiscordLaunchChange,
  DiscordLaunchSaveInput,
  DiscordLaunchVerification,
  DiscordLaunchVerifyInput,
} from '@relay/shared/domain';
import type { DataFolders } from './data-folders';
import type { DiscordSettingsStore } from './discord-settings-store';
import type { IdentityReplacement } from './identity-replacement';
import { SecretSettingsRepository } from './secret-settings-repository';
import { EnteredSettingsWriter } from './settings-writer';
import { TerminalSettingsWriter } from './terminal-settings-writer';
import type { TerminalTakeover } from './terminal-takeover';

interface Candidate {
  readonly botToken: string;
  readonly knownOwnerId: string | null;
  readonly terminal?: BridgeConfig;
}

interface Pending extends Candidate {
  readonly id: string;
  readonly source: DiscordLaunchVerifyInput['source'];
  readonly application: InspectedApplication;
  readonly changes?: readonly SettingsChange[];
}

export type SaveOutcome =
  | { readonly status: 'saved' }
  | { readonly status: 'confirmation-required'; readonly changes: DiscordLaunchChange[] };

export interface ApplicationDeskDeps {
  readonly inspector: ApplicationInspector;
  readonly settings: DiscordSettingsStore;
  readonly takeover: Pick<TerminalTakeover, 'read' | 'complete'>;
  readonly folders: Pick<DataFolders, 'fresh'>;
  readonly replacement: Pick<IdentityReplacement, 'run'>;
  readonly newId: () => string;
}

const toChange = (change: SettingsChange): DiscordLaunchChange => {
  if (change.kind === 'token') {
    return change;
  }
  const { before, name, after } = change;
  return { kind: 'value', name, before: before.state === 'valid' ? before.value : null, after };
};

const ownerOf = ({ owner }: InspectedApplication, entered: string | null): string => {
  if (owner.kind === 'user') {
    return owner.id;
  }
  if (entered === null) {
    throw new ValidationError('Zadaj svoje ID používateľa z Discordu.');
  }
  return entered;
};

const historyOwnerOf = ({ id }: InspectedApplication, { terminal }: Candidate): string | null =>
  terminal?.applicationId === id ? terminal.ownerId : null;

export class ApplicationDesk {
  private pending: Pending | null = null;

  constructor(private readonly deps: ApplicationDeskDeps) {}

  async verify(input: DiscordLaunchVerifyInput): Promise<DiscordLaunchVerification> {
    const candidate = await this.candidate(input);
    const inspection = await this.deps.inspector.inspect(candidate.botToken);
    if (inspection.status !== 'found') {
      return { status: 'failed', reason: inspection.status };
    }
    const { application } = inspection;
    const { source } = input;
    this.pending = { ...candidate, id: this.deps.newId(), source, application };
    return {
      status: 'found',
      verificationId: this.pending.id,
      source,
      application: { id: application.id, name: application.name },
      owner: application.owner,
      knownOwnerId: candidate.knownOwnerId,
      historyOwnerId: historyOwnerOf(application, candidate),
      concerns: [...application.concerns],
    };
  }

  async save(input: DiscordLaunchSaveInput): Promise<SaveOutcome> {
    const { pending } = this;
    if (pending?.id !== input.verificationId) {
      throw new ConflictError('Overenie už neplatí. Over token znova.');
    }
    const { application, botToken } = pending;
    const ownerId = ownerOf(application, input.ownerId);
    const repository = this.repositoryFor(pending);
    const outcome = await new SaveSettings(repository).save(
      { applicationId: application.id, ownerId, botToken },
      input.confirmed ? pending.changes : undefined,
    );
    if (outcome.status === 'confirmation-required') {
      this.pending = { ...pending, changes: outcome.changes };
      return { status: outcome.status, changes: outcome.changes.map(toChange) };
    }
    if (outcome.status === 'unchanged') {
      await repository.rename();
    }
    this.pending = null;
    return { status: 'saved' };
  }

  private repositoryFor({ application, terminal }: Pending): SecretSettingsRepository {
    const { settings } = this.deps;
    const writer =
      terminal === undefined
        ? new EnteredSettingsWriter(this.deps)
        : new TerminalSettingsWriter(this.deps, terminal);
    return new SecretSettingsRepository(settings, application.name, writer);
  }

  private async candidate(input: DiscordLaunchVerifyInput): Promise<Candidate> {
    if (input.source === 'token') {
      const stored = await this.deps.settings.load();
      return { botToken: input.token, knownOwnerId: stored?.ownerId ?? null };
    }
    if (input.source === 'terminal') {
      const terminal = await this.deps.takeover.read();
      return { botToken: terminal.botToken, knownOwnerId: terminal.ownerId, terminal };
    }
    const saved = await this.deps.settings.load();
    if (saved === null) {
      throw new ConflictError('Token bota ešte nie je uložený.');
    }
    return { botToken: saved.botToken, knownOwnerId: saved.ownerId };
  }
}
