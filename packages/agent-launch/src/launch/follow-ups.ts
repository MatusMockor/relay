import type { LaunchFollowUp, LaunchRecord, StartedLaunch } from '../contract';

const followUpOf = ({ requestKey, createdAt, choice, remember }: LaunchRecord): LaunchFollowUp => ({
  requestKey,
  launchedAt: createdAt,
  choice,
  remember,
});

export const withFollowUps = (
  outcome: StartedLaunch,
  records: readonly LaunchRecord[],
): StartedLaunch => {
  const followUps = records.filter((record) => record.isFollowUpPending).map(followUpOf);
  return followUps.length === 0 ? outcome : { ...outcome, followUps };
};
