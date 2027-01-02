import type { AgentRun } from '@relay/shared/domain';
import { FAILED_WINDOW_MS, isWithinWindow } from '../core/shown-window';
import { toIso } from '../core/timestamp';
import { needsNewListing } from './active-changes';
import { conversationsOf, finishedIn, waitingIn } from './hermes-conversations';
import type { HermesEndings } from './hermes-endings';
import type { HermesNeeds } from './hermes-needs';
import { toHermesRuns } from './hermes-run-mapper';
import {
  type HermesActiveSession,
  HermesActiveListSchema,
  type HermesListedSession,
  HermesSessionListSchema,
} from './hermes-schemas';
import type { HermesSocket } from './hermes-socket';

const LIVE_LIMIT = 200;
const STORED_LIMIT = 50;

export interface HermesProfile {
  readonly name: string;
  readonly label: string;
}

export interface ProfileRead {
  readonly socket: HermesSocket;
  readonly now: Date;
  readonly signal: AbortSignal;
}

export interface ProfileRuns {
  readonly runs: AgentRun[];
  readonly limited: boolean;
}

export interface HermesProfileReaderOptions {
  readonly baseUrl: string;
  readonly endings: HermesEndings;
  readonly needs: HermesNeeds;
}

interface Listing {
  readonly active: readonly HermesActiveSession[];
  readonly sessions: readonly HermesListedSession[];
  readonly limited: boolean;
}

const isCut = (stored: readonly HermesListedSession[], now: Date): boolean => {
  const last = stored.at(-1);
  const activity = last?.last_active_at ?? last?.started_at;
  return (
    activity !== undefined &&
    isWithinWindow({ state: 'failed', updatedAt: toIso(activity * 1000) }, now)
  );
};

export class HermesProfileReader {
  private readonly listings = new Map<string, Listing>();

  constructor(private readonly options: HermesProfileReaderOptions) {}

  keepOnly(profiles: ReadonlySet<string>): void {
    this.options.endings.keepOnly(profiles);
    this.options.needs.keepOnly(profiles);
    [...this.listings.keys()]
      .filter((profile) => !profiles.has(profile))
      .forEach((profile) => {
        this.listings.delete(profile);
      });
  }

  async read(profile: HermesProfile, input: ProfileRead): Promise<ProfileRuns> {
    const { socket } = input;
    const [active, listing] = await Promise.all([
      this.active(profile, socket),
      this.listing(profile, input),
    ]);
    return this.runsOf(profile, active, listing, input);
  }

  async readActive(profile: HermesProfile, input: ProfileRead): Promise<ProfileRuns> {
    const active = await this.active(profile, input.socket);
    const known = this.listings.get(profile.name);
    const listing =
      known === undefined || needsNewListing(known.active, active, known.sessions)
        ? await this.listing(profile, input)
        : known;
    return this.runsOf(profile, active, listing, input);
  }

  private async listing(
    profile: HermesProfile,
    { socket, now }: ProfileRead,
  ): Promise<Omit<Listing, 'active'>> {
    const [live, stored] = await Promise.all([
      this.list(profile, socket, 'live', LIVE_LIMIT),
      this.list(profile, socket, 'stored', STORED_LIMIT),
    ]);
    const hasMore = stored.next_cursor !== null && stored.sessions.length >= STORED_LIMIT;
    return {
      sessions: [...stored.sessions, ...live.sessions],
      limited: live.sessions.length >= LIVE_LIMIT || (hasMore && isCut(stored.sessions, now)),
    };
  }

  private async runsOf(
    { name, label }: HermesProfile,
    active: readonly HermesActiveSession[],
    { sessions, limited }: Omit<Listing, 'active'>,
    { socket, now, signal }: ProfileRead,
  ): Promise<ProfileRuns> {
    this.listings.set(name, { active, sessions, limited });
    const { baseUrl, endings, needs } = this.options;
    const conversations = conversationsOf(active, sessions);
    const since = (now.getTime() - FAILED_WINDOW_MS) / 1000;
    const [asked, ended] = await Promise.all([
      needs.read(socket, name, waitingIn(conversations)),
      endings.read(name, finishedIn(conversations, since), { signal, now }),
    ]);
    const context = { profile: name, profileName: label, baseUrl, now };
    return {
      runs: toHermesRuns(conversations, { ...context, needs: asked, endings: ended }),
      limited,
    };
  }

  private async active({ name }: HermesProfile, socket: HermesSocket) {
    const { sessions } = await socket.call(
      'session.active_list',
      { profile: name },
      HermesActiveListSchema,
    );
    return sessions;
  }

  private list(
    { name }: HermesProfile,
    socket: HermesSocket,
    scope: 'live' | 'stored',
    limit: number,
  ) {
    return socket.call(
      'session.list',
      { profile: name, scope, picker: true, limit },
      HermesSessionListSchema,
    );
  }
}
