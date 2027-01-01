import { openAgentWorkOf } from '../../state/folders';
import { useUiStore } from '../../state/ui-store';
import { SOURCE_LABEL } from '../sources/source-names';

export function AgentWorkSide() {
  const work = useUiStore((state) => openAgentWorkOf(state.folder));
  return work === null ? null : <div className="aw-side">{SOURCE_LABEL[work.source]}</div>;
}
