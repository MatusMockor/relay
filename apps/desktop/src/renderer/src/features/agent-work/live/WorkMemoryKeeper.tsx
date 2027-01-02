import { AGENT_WORK_SOURCES, type AgentWorkSourceKind } from '@relay/shared';
import { useEffect, useRef } from 'react';
import { useVisibleAgentSources } from '../../agents/use-visible-overview';
import { isOtherSetup, type SetupMark, useSetupOf } from './use-setup-mark';
import { forgetWorkOf, resetWorkMemory } from './work-store';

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
