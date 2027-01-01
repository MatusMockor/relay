import { randomUUID } from 'node:crypto';
import { FakeT3Server } from '@relay/agent-launch/testing';
import { AGENT_ID, COMPANY_ID, issueId, T3Stub } from '@relay/agent-overview/testing';
import { HermesDesk } from './hermes/hermes-desk';
import { PaperclipDesk } from './paperclip/paperclip-desk';
import { deskIssue, deskRun, minutesAgo } from './paperclip/paperclip-issue';

export interface AgentWorld {
  readonly t3: T3Stub;
  readonly hermes: HermesDesk;
  readonly paperclip: PaperclipDesk;
  readonly launcher: FakeT3Server;
  readonly secrets: readonly string[];
  close(): Promise<void>;
}

export const LAUNCH_CODE = 'PAIR-1234';
export const ABANDONED_CODE = 'PAIR-9876';

const seedT3 = (stub: T3Stub): void => {
  const thread = (title: string, status: string, minutes: number, extra = {}) => ({
    threadId: `mcp:launch:${String(minutes)}`,
    projectId: 'project-1',
    title,
    status,
    updatedAt: minutesAgo(minutes),
    ...extra,
  });
  stub.environments.set('env-own', {
    label: 'own',
    status: 'reachable',
    threads: [
      thread('Oprava exportu faktúr', 'running', 2),
      thread('Ktorú verziu API použiť?', 'waiting', 6, { waitingForInput: true }),
      thread('Aktualizácia závislostí', 'failed', 40),
      thread('Refaktor nastavení', 'completed', 90),
    ],
  });
};

const seedHermes = (desk: HermesDesk): void => {
  const startedAt = Date.now() / 1_000 - 900;
  desk.profiles.set('work', 'Práca');
  const running = desk.add({
    id: 'hermes-1',
    profile: 'work',
    title: 'Ranný prehľad správ',
    startedAt,
  });
  running.submit(randomUUID(), 'Priprav ranný prehľad správ.');
  const finished = desk.add({
    id: 'hermes-2',
    profile: 'work',
    title: 'Zhrnutie týždňa',
    startedAt,
    isLive: false,
  });
  finished.say('user', 'Zhrň uplynulý týždeň.');
  finished.say('assistant', 'Tento týždeň pribudli dve vydania.');
};

const seedPaperclip = (desk: PaperclipDesk): void => {
  desk.companies.push({
    id: COMPANY_ID,
    name: 'Acme Demo',
    status: 'active',
    issuePrefix: 'ACM',
    agents: [{ id: AGENT_ID, name: 'Robin', status: 'idle' }],
  });
  desk.issues.push(
    deskIssue({
      id: issueId(1),
      companyId: COMPANY_ID,
      identifier: 'ACM-1',
      title: 'Úloha 1',
      status: 'in_progress',
      assigneeAgentId: AGENT_ID,
      runs: [deskRun(AGENT_ID, 'running', 12)],
    }),
  );
  desk.cards = [
    {
      id: 'card-1',
      sourceKind: 'approval',
      whyNow: 'Čaká na schválenie',
      subject: { id: 'subject-1', title: 'Schváliť návrh rozpočtu', href: '/ACM/approvals/1' },
      activityAt: minutesAgo(4),
    },
  ];
};

export const startAgentWorld = async (): Promise<AgentWorld> => {
  const [t3, hermes, paperclip, launcher] = await Promise.all([
    new T3Stub().start(),
    new HermesDesk().start(),
    new PaperclipDesk().start(),
    FakeT3Server.start(),
  ]);
  seedT3(t3);
  seedHermes(hermes);
  seedPaperclip(paperclip);
  [LAUNCH_CODE, ABANDONED_CODE].forEach((code) => {
    launcher.addPairingCode(code);
  });
  return {
    t3,
    hermes,
    paperclip,
    launcher,
    secrets: [t3.token, t3.pairingCode, LAUNCH_CODE, ABANDONED_CODE, 'access-2', 'refresh-2'],
    close: async () => {
      await Promise.all([t3.stop(), hermes.stop(), paperclip.stop(), launcher.stop()]);
    },
  };
};
