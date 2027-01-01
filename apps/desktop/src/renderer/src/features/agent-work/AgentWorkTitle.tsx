import type { AgentWorkRef } from '@relay/shared';
import { Status } from '@relay/ui';
import { AgentSourceLogo } from '../agents/AgentSourceLogo';
import { RUN_STATE, SOURCE_NAME } from '../agents/source-meta';
import { workStatus } from './live/work-problem';
import { useWork } from './live/work-store';
import { useWorkRun } from './runs/use-work-runs';

export function AgentWorkTitle({ work }: { readonly work: AgentWorkRef }) {
  const run = useWorkRun(work);
  const status = workStatus(useWork(work)) ?? (run === null ? null : RUN_STATE[run.state]);
  return (
    <span className="cm-ws">
      <AgentSourceLogo source={work.source} />
      <span className="cm-ws-n">{SOURCE_NAME[work.source]}</span>
      {status === null ? null : <Status tone={status.tone} label={status.label} />}
    </span>
  );
}
