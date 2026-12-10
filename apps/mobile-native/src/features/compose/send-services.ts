import type { DeferredQueue } from '@relay/client';
import type { DraftContent } from '@relay/shared';
import {
  type BackgroundTime,
  type ProblemLog,
  warnInConsole,
} from '../../platform/background-time';
import { SendBackground } from '../../platform/send-background';
import { ActiveSends } from './active-sends';
import { sessionIdOfJournal, useComposerSessions } from './composer-sessions';
import { JournalDraftSaver, systemTimers, type Timers } from './journal-draft-saver';
import type { JournalFiles } from './journal-files';
import { FollowUps } from './follow-ups';
import { randomHexId } from './journal-mail';
import { QueuedSends } from './queued-sends';
import { SURVIVOR_READ_TIMEOUT_MS } from './gone-parent-release';
import { DELIVERED_WRITE_RETRY_MS } from './persist-delivered';
import { RecoveryChecks } from './recovery-checks';
import { ReleasedThreads } from './released-threads';
import { SendJournal } from './send-journal';
import { SAVE_FAILED } from './send-texts';
import { SEND_REPLY_WATCHDOG_MS } from './send-watchdog';

export type RandomBytes = (bytes: Uint8Array) => void;

export interface SendServices {
  readonly journal: SendJournal;
  readonly drafts: JournalDraftSaver;
  readonly background: SendBackground;
  readonly active: ActiveSends;
  readonly queued: QueuedSends;
  readonly followUps: FollowUps;
  readonly releases: ReleasedThreads;
  readonly checks: RecoveryChecks;
  readonly random: RandomBytes;
  readonly log: ProblemLog;
  readonly sendWatchdogMs: number;
  readonly survivorReadMs: number;
  readonly deliveredRetryMs: readonly number[];
}

export interface SendServicesInput {
  readonly files: JournalFiles;
  readonly queue: DeferredQueue;
  readonly time: BackgroundTime | null;
  readonly random: RandomBytes;
  readonly now: () => Date;
  readonly timers?: Timers;
  readonly log?: ProblemLog;
  readonly lookupTimeoutMs?: number;
  readonly sendWatchdogMs?: number;
  readonly survivorReadMs?: number;
  readonly deliveredRetryMs?: readonly number[];
}

const warnComposer = (journalId: string): void => {
  const sessionId = sessionIdOfJournal(journalId);
  if (sessionId === null) {
    return;
  }
  useComposerSessions.getState().setNotice(sessionId, SAVE_FAILED);
};

export const createSendServices = ({
  files,
  queue,
  time,
  random,
  now,
  timers = systemTimers,
  log = warnInConsole,
  lookupTimeoutMs,
  sendWatchdogMs = SEND_REPLY_WATCHDOG_MS,
  survivorReadMs = SURVIVOR_READ_TIMEOUT_MS,
  deliveredRetryMs = DELIVERED_WRITE_RETRY_MS,
}: SendServicesInput): SendServices => {
  const journal = new SendJournal(files, randomHexId(random), now, log);
  const releases = new ReleasedThreads((): readonly DraftContent[] => drafts.queuedDrafts());
  const failed = (id: string, error: unknown): void => {
    log(`The edited draft ${id} could not be saved: ${String(error)}`);
    warnComposer(id);
  };
  const drafts = new JournalDraftSaver(journal, timers, failed, releases);
  return {
    journal,
    drafts,
    background: new SendBackground(queue, time, log),
    active: new ActiveSends(),
    queued: new QueuedSends(),
    followUps: new FollowUps(),
    releases,
    checks: new RecoveryChecks(lookupTimeoutMs),
    random,
    log,
    sendWatchdogMs,
    survivorReadMs,
    deliveredRetryMs,
  };
};
