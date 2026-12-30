import { FakeT3Server } from '@relay/agent-launch/testing';
import {
  AGENT_ID,
  HermesStub,
  issueId,
  PaperclipStub,
  T3Stub,
} from '@relay/agent-overview/testing';

export interface AgentWorld {
  readonly t3: T3Stub;
  readonly hermes: HermesStub;
  readonly paperclip: PaperclipStub;
  readonly launcher: FakeT3Server;
  readonly secrets: readonly string[];
  close(): Promise<void>;
}

export const LAUNCH_CODE = 'PAIR-1234';
export const ABANDONED_CODE = 'PAIR-9876';

const minutesAgo = (minutes: number): string =>
  new Date(Date.now() - minutes * 60_000).toISOString();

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

const seedHermes = (stub: HermesStub): void => {
  const startedAt = Date.now() / 1_000 - 900;
  const session = (id: string, title: string, extra = {}) => ({
    id,
    title,
    preview: '',
    message_count: 4,
    started_at: startedAt,
    ...extra,
  });
  stub.profiles.set('work', {
    displayName: 'Práca',
    active: [session('hermes-1', 'Ranný prehľad správ', { status: 'working' })],
    live: [session('hermes-1', 'Ranný prehľad správ', { last_active_at: startedAt + 600 })],
    stored: [session('hermes-2', 'Zhrnutie týždňa', { last_active_at: startedAt })],
  });
};

const seedPaperclip = (stub: PaperclipStub): void => {
  stub.live = [
    {
      id: 'run-1',
      agentId: AGENT_ID,
      agentName: 'Robin',
      status: 'running',
      issueId: issueId(1),
      createdAt: minutesAgo(12),
      startedAt: minutesAgo(12),
    },
  ];
  stub.cards = [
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
    new HermesStub().start(),
    new PaperclipStub().start(),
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
