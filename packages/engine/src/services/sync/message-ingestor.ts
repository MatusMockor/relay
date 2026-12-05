import type { ParsedMessage } from '../../model/parsed-message';
import type { PlacementIdentity, PlacementMatch } from '../../model/placement-ingest';
import type { RawMessage, RemoteMessageMeta, RemoteMessageSummary } from '../../model/remote-mail';
import { errorMessage } from '../shared/mail-provider-sessions';
import { CreatedIngest } from './created-ingest';
import { summaryMessage } from './history/summary-message';
import type { FetchedMessage, IngestOutcome, IngestTarget } from './ingest-target';
import type { MessageIngestorDeps } from './ingestor-deps';
import { PlacedIngest } from './placed-ingest';
import { needsParse } from './placement-effects';
import { identityOf } from './placement-identity';
import { calendarReadOf, liveSummaryFetch } from './live-summary';
import { summaryEffects } from './summary-effects';

export type { IngestOutcome, IngestTarget } from './ingest-target';
export type { MessageIngestorDeps } from './ingestor-deps';

export type SummaryOrigin = 'history' | 'live';

export class MessageIngestor {
  private readonly created: CreatedIngest;
  private readonly placed: PlacedIngest;

  constructor(private readonly deps: MessageIngestorDeps) {
    this.created = new CreatedIngest(deps);
    this.placed = new PlacedIngest(deps);
  }

  ingest(target: IngestTarget, raw: RawMessage): Promise<IngestOutcome> {
    return this.ingestRemote(target, {
      remote: raw,
      source: raw.source,
      bodyState: 'local',
      parse: () => this.deps.parser.parse(raw.source),
    });
  }

  async ingestSummary(
    target: IngestTarget,
    summary: RemoteMessageSummary,
    origin: SummaryOrigin = 'history',
  ): Promise<IngestOutcome> {
    if (origin === 'history') {
      return this.ingestRemote(
        { ...target, history: true },
        {
          remote: summary,
          source: null,
          bodyState: 'remote',
          parse: () => summaryMessage(this.deps.parser, summary, { keepHeaders: false }),
        },
      );
    }
    const effects = await summaryEffects(target, summary, calendarReadOf(target));
    return this.ingestRemote(target, liveSummaryFetch(this.deps, target, summary, effects));
  }

  async canAttachMeta(target: IngestTarget, remote: RemoteMessageMeta): Promise<boolean> {
    return (await this.metaMatch(target, remote)) !== null;
  }

  async tryAttachMeta(
    target: IngestTarget,
    remote: RemoteMessageMeta,
  ): Promise<IngestOutcome | null> {
    const found = await this.metaMatch(target, remote);
    if (found === null) {
      return null;
    }
    const { identity, match } = found;
    return this.placed.apply(
      target,
      {
        remote,
        source: null,
        bodyState: 'local',
        parse: () => Promise.reject(new Error('Unexpected parse during metadata placement')),
      },
      identity,
      match,
      null,
    );
  }

  private async metaMatch(
    target: IngestTarget,
    remote: RemoteMessageMeta,
  ): Promise<{ identity: PlacementIdentity; match: PlacementMatch } | null> {
    const identity = identityOf(target, remote, null);
    if (!identity.labelBased || identity.emailId === null) {
      return null;
    }
    const match = await this.deps.messages.matchPlacement(identity);
    if (match === null || match.message.bodyState === 'remote' || needsParse(target, match)) {
      return null;
    }
    return { identity, match };
  }

  private async ingestRemote(
    target: IngestTarget,
    fetched: FetchedMessage,
  ): Promise<IngestOutcome> {
    const identity = identityOf(target, fetched.remote, null);
    const match = await this.deps.messages.matchPlacement(identity);
    if (match === null) {
      return this.parseAndPlace(target, fetched);
    }
    const placed = await this.placed.apply(target, fetched, identity, match, null);
    return placed ?? this.parseAndPlace(target, fetched);
  }

  private async parseAndPlace(
    target: IngestTarget,
    fetched: FetchedMessage,
  ): Promise<IngestOutcome> {
    const parsed = await fetched.parse().catch((error: unknown) => error);
    if (!isParsed(parsed)) {
      return { kind: 'skipped', reason: errorMessage(parsed) };
    }
    const identity = identityOf(target, fetched.remote, parsed.messageIdHeader);
    const match = await this.deps.messages.matchPlacement(identity);
    if (match === null) {
      return this.created.create(target, fetched, identity, parsed);
    }
    const placed = await this.placed.apply(target, fetched, identity, match, parsed);
    return placed ?? this.created.create(target, fetched, identity, parsed);
  }
}

const isParsed = (value: unknown): value is ParsedMessage =>
  typeof value === 'object' && value !== null && !(value instanceof Error) && 'headers' in value;
