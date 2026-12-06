import type { DeferredQueue } from '@relay/client';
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
import { RecoveryChecks } from './recovery-checks';
import { SendJournal } from './send-journal';
import { SAVE_FAILED } from './send-texts';

export type RandomBytes = (bytes: Uint8Array) => void;

export interface SendServices {
  readonly journal: SendJournal;
  readonly drafts: JournalDraftSaver;
  readonly background: SendBackground;
  readonly active: ActiveSends;
  readonly followUps: FollowUps;
  readonly checks: RecoveryChecks;
  readonly random: RandomBytes;
  readonly log: ProblemLog;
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
}: SendServicesInput): SendServices => {
  const journal = new SendJournal(files, randomHexId(random), now, log);
  const drafts = new JournalDraftSaver(journal, timers, (id, error) => {
    log(`The edited draft ${id} could not be saved: ${String(error)}`);
    warnComposer(id);
  });
  return {
    journal,
    drafts,
    background: new SendBackground(queue, time, log),
    active: new ActiveSends(),
    followUps: new FollowUps(),
    checks: new RecoveryChecks(lookupTimeoutMs),
    random,
    log,
  };
};
