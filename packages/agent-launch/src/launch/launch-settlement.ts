import type {
  EarlierLaunches,
  LaunchOutcome,
  LaunchReconciler,
  LaunchRecord,
  LaunchRecordRepository,
  LaunchSource,
  StartedLaunch,
} from '../contract';
import type { SessionSource } from '../ports';
import { failedLaunch, toFailedLaunch } from './launch-failure';
import type { LostLaunchFinder } from './lost-launch-finder';
import { createSourceFingerprint } from './source-fingerprint';
import { threadUrl } from './thread-url';

export const UNCERTAIN = failedLaunch(
  'uncertain',
  'Neviem potvrdiť, či vlákno vzniklo. Pozri zoznam vlákien v T3 Code a over to znova.',
);

const isUncertain = ({ outcome }: LaunchRecord): boolean =>
  outcome.status === 'failed' && outcome.reason === 'uncertain';

const createdAt = (record: LaunchRecord): number => Date.parse(record.createdAt);

const newestStart = (records: readonly LaunchRecord[]): StartedLaunch | null =>
  records
    .toSorted((left, right) => createdAt(left) - createdAt(right))
    .map(({ outcome }) => outcome)
    .findLast((outcome) => outcome.status === 'started') ?? null;

const unsettledRecords = (records: readonly LaunchRecord[]): LaunchRecord[] => {
  const started = records.filter(({ outcome }) => outcome.status === 'started');
  const lastStart = Math.max(...started.map(createdAt));
  return records
    .filter((record) => isUncertain(record) && createdAt(record) > lastStart)
    .toSorted((left, right) => createdAt(right) - createdAt(left));
};

export const startedOutcome = ({ choice }: LaunchRecord, threadId: string): StartedLaunch => ({
  status: 'started',
  environmentId: choice.environmentId,
  threadId,
  url: threadUrl(choice.environmentId, threadId),
});

export class LaunchSettlement implements LaunchReconciler {
  constructor(
    private readonly records: LaunchRecordRepository,
    private readonly sessions: SessionSource,
    private readonly lostLaunches: LostLaunchFinder,
  ) {}

  async reconcile(source: LaunchSource): Promise<EarlierLaunches> {
    const records = await this.records.findBySource(createSourceFingerprint(source));
    const outcomes = await Promise.all(
      unsettledRecords(records).map((record) => this.settleAgain(record)),
    );
    const recovered = outcomes.find((outcome) => outcome.status === 'started');
    if (recovered !== undefined) {
      return { started: recovered, unsettled: null };
    }
    const started = newestStart(records);
    return {
      started: started && { ...started, isEarlier: true },
      unsettled: outcomes.find((outcome) => outcome.status === 'failed') ?? null,
    };
  }

  async settle(record: LaunchRecord): Promise<LaunchOutcome> {
    try {
      const session = await this.sessions.current();
      const { environmentId } = record.choice;
      const remote = environmentId === session.environmentId ? undefined : environmentId;
      const thread = await this.lostLaunches.find(remote, record.requestKey);
      if (thread === null) {
        return UNCERTAIN;
      }
      return await this.finish(record, startedOutcome(record, thread.threadId));
    } catch (error) {
      const failed = toFailedLaunch(error);
      if (failed === null) {
        throw error;
      }
      return failed;
    }
  }

  private async settleAgain(record: LaunchRecord): Promise<LaunchOutcome> {
    const outcome = await this.settle(record);
    if (outcome.status === 'failed') {
      return outcome;
    }
    const { choice, remember } = record;
    return { ...outcome, isEarlier: true, recovered: { choice, remember } };
  }

  async finish(record: LaunchRecord, outcome: LaunchOutcome): Promise<LaunchOutcome> {
    await this.records.save({ ...record, outcome });
    return outcome;
  }
}
