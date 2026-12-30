import type { AgentOverview, AgentSourceSnapshot } from '@relay/shared';
import { Button, Status } from '@relay/ui';
import { openAgentSettings } from './open-agent-settings';
import { SOURCE_NAME, SOURCE_STATUS } from './source-meta';

function AgentSourceCard({ snapshot }: { readonly snapshot: AgentSourceSnapshot }) {
  const { tone, label, action } = SOURCE_STATUS[snapshot.status];
  const name = SOURCE_NAME[snapshot.source];
  return (
    <section className="ag-src" aria-label={name}>
      <div className="ag-src-l">
        <b>{name}</b>
        <Status tone={tone} label={label} />
      </div>
      {snapshot.detail === null ? null : <p>{snapshot.detail}</p>}
      {action === null ? null : <Button onClick={openAgentSettings}>{action}</Button>}
    </section>
  );
}

export function AgentSourceStrip({ overview }: { readonly overview: AgentOverview }) {
  return (
    <div className="ag-srcs">
      {overview.map((snapshot) => (
        <AgentSourceCard key={snapshot.source} snapshot={snapshot} />
      ))}
    </div>
  );
}
