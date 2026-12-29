import type {
  LaunchOutcome,
  LaunchReconciler,
  LaunchRecord,
  LaunchRecordRepository,
  LaunchSource,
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

const unsettledRecords = (records: readonly LaunchRecord[]): LaunchRecord[] => {
  const started = records.filter(({ outcome }) => outcome.status === 'started');
  const lastStart = Math.max(...started.map(createdAt));
  return records.filter((record) => isUncertain(record) && createdAt(record) > lastStart);
};

export const startedOutcome = ({ choice }: LaunchRecord, threadId: string): LaunchOutcome => ({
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

  async reconcile(source: LaunchSource): Promise<LaunchOutcome | null> {
    const records = await this.records.findBySource(createSourceFingerprint(source));
    const outcomes = await Promise.all(
      unsettledRecords(records).map((record) => this.settle(record)),
    );
    const started = outcomes.find(({ status }) => status === 'started');
    if (started?.status === 'started') {
      return { ...started, isEarlier: true };
    }
    return outcomes[0] ?? null;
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

  async finish(record: LaunchRecord, outcome: LaunchOutcome): Promise<LaunchOutcome> {
    await this.records.save({ ...record, outcome });
    return outcome;
  }
}
