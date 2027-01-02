import { AGENT_WORK_SOURCES, type AgentWorkSourceKind } from '@relay/shared';
import { useEffect, useRef } from 'react';
import { openAgentWorkOf } from '../../../state/folders';
import { setUi, useUiStore } from '../../../state/ui-store';
import { useVisibleAgentSources } from '../../agents/use-visible-overview';
import { forgetRetriesOf } from '../retry/retry-store';
import { isOtherSetup, type SetupMark, useLoadedSetupOf } from './use-setup-mark';
import { forgetWorkOf, resetWorkMemory } from './work-store';

const forgetSource = (source: AgentWorkSourceKind): void => {
  forgetWorkOf(source);
  const { folder, workDocument } = useUiStore.getState();
  if (workDocument !== null && openAgentWorkOf(folder)?.source === source) {
    setUi({ workDocument: null });
  }
};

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
      forgetSource(source);
    }
  }, [source, visible]);
  useEffect(() => {
    const before = known.current;
    known.current = mark ?? before;
    if (before !== null && mark !== null && isOtherSetup(before, mark)) {
      forgetSource(source);
      forgetRetriesOf(source);
    }
  }, [mark, source]);
  return null;
}

export function WorkMemoryKeeper() {
  const sources = useVisibleAgentSources();
  const setupOf = useLoadedSetupOf();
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
