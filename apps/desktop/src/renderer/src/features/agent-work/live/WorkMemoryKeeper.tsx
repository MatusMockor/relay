import { AGENT_WORK_SOURCES, type AgentWorkSourceKind } from '@relay/shared';
import { useEffect, useRef } from 'react';
import { useVisibleAgentSources } from '../../agents/use-visible-overview';
import { forgetRetriesOf } from '../retry/retry-store';
import { type SetupMark, useSetupOf } from './use-setup-mark';
import { forgetWorkOf, resetWorkMemory } from './work-store';

const isOtherSetup = (known: SetupMark, current: SetupMark): boolean =>
  known.connection !== current.connection ||
  (known.signIn !== current.signIn && current.signIn !== 'expired');

function SourceKeeper({
  source,
  visible,
  mark,
}: {
  readonly source: AgentWorkSourceKind;
  readonly visible: boolean;
  readonly mark: SetupMark | null;
}) {
  const known = useRef(mark);
  useEffect(() => {
    if (!visible) {
      forgetWorkOf(source);
    }
  }, [source, visible]);
  useEffect(() => {
    const before = known.current;
    known.current = mark ?? before;
    if (before !== null && mark !== null && isOtherSetup(before, mark)) {
      forgetWorkOf(source);
      forgetRetriesOf(source);
    }
  }, [mark, source]);
  return null;
}

export function WorkMemoryKeeper() {
  const sources = useVisibleAgentSources();
  const setupOf = useSetupOf();
  useEffect(() => resetWorkMemory, []);
  return AGENT_WORK_SOURCES.map((source) => (
    <SourceKeeper
      key={source}
      source={source}
      visible={sources?.includes(source) ?? true}
      mark={setupOf(source)}
    />
  ));
}
