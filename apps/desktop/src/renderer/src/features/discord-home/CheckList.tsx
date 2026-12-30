import type {
  AgentOverview,
  AgentSourceSnapshot,
  DiscordCheck,
  DiscordShortcut,
} from '@relay/shared';
import { Button } from '@relay/ui';
import { useAppContext } from '../../data/hooks/services-context';
import { useNow } from '../calendar/use-now';
import { openSourceSetup } from '../connect/source-connection';
import { joinDiscordCheck, t3SnapshotOf } from '../discord-checks/discord-check-state';
import { CheckRow } from './CheckRow';

export interface CheckListProps {
  readonly checks: readonly DiscordCheck[];
  readonly shortcuts: readonly DiscordShortcut[];
  readonly overview: AgentOverview;
  readonly isStateKnown: boolean;
}

function StateNote({ snapshot }: { readonly snapshot: AgentSourceSnapshot | null }) {
  if (snapshot?.status === 'ok') {
    return null;
  }
  if (snapshot?.status === 'offline') {
    return <p className="dh-none">T3 Code teraz neodpovedá, stav kontrol sa nedá zistiť.</p>;
  }
  return (
    <div className="dh-service">
      <p>Stav kontrol uvidíš, keď v Relay pripojíš T3 Code.</p>
      <Button
        onClick={() => {
          openSourceSetup('t3');
        }}
      >
        Pripojiť T3 Code
      </Button>
    </div>
  );
}

export function CheckList({ checks, isStateKnown, overview, shortcuts }: CheckListProps) {
  const app = useAppContext();
  const minute = useNow();
  const now = app.now?.() ?? minute;
  const joined = checks.map((check) => joinDiscordCheck(check, overview, now));
  const hasUnknown = joined.some(({ state }) => state === 'unknown');
  return (
    <>
      {isStateKnown && hasUnknown ? <StateNote snapshot={t3SnapshotOf(overview)} /> : null}
      <ul className="dh-list" aria-label="Posledné kontroly" aria-busy={!isStateKnown}>
        {joined.map((item) => (
          <CheckRow key={item.check.key} joined={item} shortcuts={shortcuts} now={now} />
        ))}
      </ul>
    </>
  );
}
