import { useMemo } from 'react';
import { useSourceReports } from '../connect/source-reports';
import { useDiscordChecks } from '../discord-checks/use-discord-checks';
import { discordRunKeys } from './discord-runs';
import type { NextFilter, NextItem, NextSection, NextSectionId } from './next-item';
import { useNextListStore } from './next-list-store';
import { filteredSections, itemsOf, nextCountOf, nextSections } from './next-model';
import { useSeenRuns } from './seen-runs-store';
import { useFirstLoadDone } from './use-first-load';
import { useMinute } from '../agents/use-minute';
import {
  type NextAgents,
  type NextMail,
  type NextMessages,
  useNextAgents,
  useNextMail,
  useNextMessages,
} from './use-next-sources';

export interface NextList {
  readonly filter: NextFilter;
  readonly sections: readonly NextSection[];
  readonly items: readonly NextItem[];
  readonly count: number;
  readonly loading: ReadonlySet<NextSectionId>;
  readonly firstLoadDone: boolean;
  readonly messages: NextMessages;
  readonly agents: NextAgents;
  readonly mail: NextMail;
  readonly updatedAt: number;
  readonly now: Date;
}

const useLoadingSections = (
  messages: NextMessages,
  agents: NextAgents,
  mail: NextMail,
  filter: NextFilter,
): ReadonlySet<NextSectionId> => {
  const reports = useSourceReports();
  const mayHave = (report: string): boolean => report === 'connected' || report === 'loading';
  const agentsExpected = [reports.t3, reports.hermes, reports.paperclip].some(mayHave);
  const waiting: readonly (readonly [NextSectionId, boolean])[] = [
    ['messages', messages.status === 'loading' && mayHave(reports.slack)],
    ['attention', agents.status === 'loading' && agentsExpected],
    ['mail', filter === 'all' && mail.status === 'loading' && mayHave(reports.mail)],
  ];
  return new Set(waiting.flatMap(([id, isWaiting]) => (isWaiting ? [id] : [])));
};

export const useNextList = (): NextList => {
  const now = useMinute();
  const messages = useNextMessages();
  const agents = useNextAgents();
  const mail = useNextMail();
  const checks = useDiscordChecks();
  const seen = useSeenRuns();
  const filter = useNextListStore((state) => state.filter);
  const loading = useLoadingSections(messages, agents, mail, filter);
  const firstLoadDone = useFirstLoadDone(loading.size, messages, agents);
  const { attention, entries } = messages;
  const { overview } = agents;
  const { threads } = mail;
  const discordRuns = useMemo(() => discordRunKeys(checks), [checks]);
  const all = useMemo(
    () => nextSections({ attention, entries, overview, discordRuns, threads, seen, now }),
    [attention, entries, overview, discordRuns, threads, seen, now],
  );
  const sections = useMemo(() => filteredSections(all, filter), [all, filter]);
  const items = useMemo(() => itemsOf(sections), [sections]);
  return {
    filter,
    sections,
    items,
    count: nextCountOf(all),
    loading,
    firstLoadDone,
    messages,
    agents,
    mail,
    updatedAt: Math.max(messages.updatedAt, agents.updatedAt, mail.updatedAt),
    now,
  };
};
