import type { AgentOverview, DiscordShortcut } from '@relay/shared';
import { Button } from '@relay/ui';
import type { AgentOverviewClient } from '../agents/agent-overview-client';
import { useAgentOverview, useVisibleAgentClient } from '../agents/use-agent-overview';
import type { DiscordCheckList } from '../discord-checks/use-discord-checks';
import { CheckList } from './CheckList';
import type { LaunchSetup } from './launch-setup';
import { ServiceState } from './ServiceState';

const NO_OVERVIEW: AgentOverview = [];

export interface ChecksSectionProps {
  readonly launch: LaunchSetup;
  readonly list: DiscordCheckList;
  readonly shortcuts: readonly DiscordShortcut[];
}

type ChecksProps = Pick<ChecksSectionProps, 'list' | 'shortcuts'>;

function FollowedChecks({
  client,
  list,
  shortcuts,
}: ChecksProps & { readonly client: AgentOverviewClient }) {
  const overview = useAgentOverview(client);
  return (
    <CheckList
      checks={list.checks}
      shortcuts={shortcuts}
      overview={overview.data ?? NO_OVERVIEW}
      isStateKnown={!overview.isPending}
    />
  );
}

function Checks({ list, shortcuts }: ChecksProps) {
  const client = useVisibleAgentClient();
  if (list.error !== null) {
    return (
      <div className="dh-service">
        <p role="alert">Zoznam kontrol sa nepodarilo načítať.</p>
        <Button onClick={list.retry}>Skúsiť znova</Button>
      </div>
    );
  }
  if (list.checks.length === 0) {
    return <p className="dh-none">Za posledných 14 dní z Discordu nevznikla žiadna kontrola.</p>;
  }
  return client === null ? (
    <CheckList checks={list.checks} shortcuts={shortcuts} overview={NO_OVERVIEW} isStateKnown />
  ) : (
    <FollowedChecks client={client} list={list} shortcuts={shortcuts} />
  );
}

export function ChecksSection({ launch, list, shortcuts }: ChecksSectionProps) {
  return (
    <section aria-labelledby="dh-checks">
      <h2 id="dh-checks">Kontroly v T3 Code</h2>
      <p>
        V Discorde klikni pravým tlačidlom na správu a vyber „Skontrolovať v kóde“. Výsledok nájdeš
        vo vlákne T3 Code.
      </p>
      <ServiceState launch={launch} />
      {launch.kind === 'browser' ? null : <Checks list={list} shortcuts={shortcuts} />}
    </section>
  );
}
