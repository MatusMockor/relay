import type {
  EarlierLaunches,
  FailedLaunch,
  LaunchOutcome,
  LaunchReconciler,
  LaunchRecord,
  LaunchRecordRepository,
  LaunchSource,
  StartedLaunch,
} from '../contract';
import type { SessionSource } from '../ports';
import { withFollowUps } from './follow-ups';
import { failedLaunch, toFailedLaunch } from './launch-failure';
import type { LostLaunchFinder } from './lost-launch-finder';
import { repeatRiskOf } from './repeat-risk';
import { createSourceFingerprint } from './source-fingerprint';
import { threadUrl } from './thread-url';

type StartedRecord = LaunchRecord & { outcome: StartedLaunch };
type FailedRecord = LaunchRecord & { outcome: FailedLaunch };

export const UNCERTAIN = failedLaunch(
  'uncertain',
  'Neviem potvrdiť, či vlákno vzniklo. Pozri zoznam vlákien v T3 Code a over to znova.',
);

const isStarted = (record: LaunchRecord): record is StartedRecord =>
  record.outcome.status === 'started';

const isFailed = (record: LaunchRecord): record is FailedRecord =>
  record.outcome.status === 'failed';

const isUncertain = (record: LaunchRecord): boolean =>
  isFailed(record) && record.outcome.reason === 'uncertain';

const createdAt = (record: LaunchRecord): number => Date.parse(record.createdAt);

const oldestFirst = (left: LaunchRecord, right: LaunchRecord): number =>
  createdAt(left) - createdAt(right);

const startsOf = (records: readonly LaunchRecord[]): StartedRecord[] =>
  records.filter(isStarted).toSorted(oldestFirst);

const newerThan = <Item extends LaunchRecord>(
  start: StartedRecord | undefined,
  records: readonly Item[],
): Item[] =>
  records.filter((record) => start === undefined || createdAt(record) > createdAt(start));

export const startedOutcome = ({ choice }: LaunchRecord, threadId: string): StartedLaunch => ({
  status: 'started',
  environmentId: choice.environmentId,
  threadId,
  url: threadUrl(choice.environmentId, threadId),
});

export const outcomeOf = (record: LaunchRecord): LaunchOutcome =>
  isStarted(record) ? withFollowUps(record.outcome, [record]) : record.outcome;

export class LaunchSettlement implements LaunchReconciler {
  constructor(
    private readonly records: LaunchRecordRepository,
    private readonly sessions: SessionSource,
    private readonly lostLaunches: LostLaunchFinder,
  ) {}

  async reconcile(source: LaunchSource): Promise<EarlierLaunches> {
    const { records, uncertain } = await this.known(source);
    const checked = await Promise.all(uncertain.map((record) => this.check(record)));
    const starts = startsOf([...records, ...checked]);
    const newest = starts.at(-1);
    const unsettled = newerThan(newest, checked.filter(isFailed)).toSorted(oldestFirst).at(-1);
    return {
      started:
        newest === undefined ? null : withFollowUps({ ...newest.outcome, isEarlier: true }, starts),
      unsettled: unsettled?.outcome ?? null,
    };
  }

  async lastUncertain(source: LaunchSource): Promise<LaunchRecord | null> {
    const { uncertain } = await this.known(source);
    return uncertain.toSorted(oldestFirst).at(-1) ?? null;
  }

  async complete(requestKey: string): Promise<void> {
    const record = await this.records.find(requestKey);
    if (record?.isFollowUpPending === true) {
      await this.records.save({ ...record, isFollowUpPending: false });
    }
  }

  async settle(record: LaunchRecord): Promise<LaunchOutcome> {
    return outcomeOf(await this.check(record));
  }

  async finish(record: LaunchRecord, outcome: LaunchOutcome): Promise<LaunchOutcome> {
    return outcomeOf(await this.store(record, outcome));
  }

  private async known(source: LaunchSource) {
    const records = await this.records.findBySource(createSourceFingerprint(source));
    const uncertain = newerThan(startsOf(records).at(-1), records.filter(isUncertain));
    return { records, uncertain };
  }

  private async check(record: LaunchRecord): Promise<LaunchRecord> {
    try {
      const session = await this.sessions.current();
      const { environmentId } = record.choice;
      const remote = environmentId === session.environmentId ? undefined : environmentId;
      const thread = await this.lostLaunches.find(remote, record.requestKey);
      if (thread === null) {
        const repeatRisk = repeatRiskOf(record, session);
        return { ...record, outcome: { ...UNCERTAIN, repeatRisk } };
      }
      return await this.store(record, startedOutcome(record, thread.threadId));
    } catch (error) {
      const failed = toFailedLaunch(error);
      if (failed === null) {
        throw error;
      }
      return { ...record, outcome: { ...failed, mayHaveStarted: true } };
    }
  }

  private async store(record: LaunchRecord, outcome: LaunchOutcome): Promise<LaunchRecord> {
    const finished = { ...record, outcome, isFollowUpPending: outcome.status === 'started' };
    await this.records.save(finished);
    return finished;
  }
}
