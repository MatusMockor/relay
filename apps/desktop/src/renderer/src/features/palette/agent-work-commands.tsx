import type { AgentOverview, AgentRun, AgentSourceKind } from '@relay/shared';
import { SourceLogo } from '../connect/SourceLogo';
import { runListOf } from '../agents/run-groups';
import { runKeyOf } from '../agents/run-key';
import { SOURCE_LABEL } from '../sources/source-names';
import type { Command } from './command';

export const agentWorkCommands = (
  overview: AgentOverview,
  sources: readonly AgentSourceKind[],
  open: (run: AgentRun) => void,
): Command[] =>
  runListOf(overview, sources)
    .runs.filter(({ work }) => work !== null)
    .map((run) => ({
      id: `agent-work-${runKeyOf(run)}`,
      label: run.title,
      sub: SOURCE_LABEL[run.source],
      keys: [],
      icon: <SourceLogo source={run.source} size={16} />,
      alias: `agent uloha rozhovor ${SOURCE_LABEL[run.source]}`,
      group: 'sources',
      typedOnly: true,
      run: () => {
        open(run);
      },
    }));
