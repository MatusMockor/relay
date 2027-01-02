import type {
  AgentOverview,
  AgentWorkDetail,
  AgentWorkDocumentCard,
  AgentWorkMessage,
  AgentWorkRef,
  AgentWorkStep,
} from '@relay/shared';
import { AgentBridgeStub, agentRun, agentSnapshot } from './agent-bridge';
import {
  AgentWorkBridgeStub,
  agentWorkDetail,
  HERMES_WORK,
  PAPERCLIP_WORK,
} from './agent-work-bridge';

export const PAPERCLIP_TITLE = 'Porovnanie dodávateľov kávy';
export const HERMES_TITLE = 'Prehľad otvorených úloh';
export const OTHER_PAPERCLIP_TITLE = 'Výber priestorov na školenie';
export const OTHER_HERMES_TITLE = 'Príprava na poradu';

export const OTHER_PAPERCLIP_WORK: AgentWorkRef = {
  source: 'paperclip',
  companyId: '11111111-1111-4111-8111-111111111111',
  issueId: '33333333-3333-4333-8333-333333333333',
};

export const OTHER_HERMES_WORK: AgentWorkRef = {
  source: 'hermes',
  profile: 'default',
  sessionId: 'session-2',
};

export const workMessage = (
  input: Partial<AgentWorkMessage> & Pick<AgentWorkMessage, 'id'>,
): AgentWorkMessage => ({
  kind: 'message',
  author: { kind: 'agent', name: 'Analytik' },
  at: '2026-12-29T09:30:00.000Z',
  markdown: input.id,
  streaming: false,
  files: [],
  requestKey: null,
  ...input,
});

export const myMessage = (
  input: Partial<AgentWorkMessage> & Pick<AgentWorkMessage, 'id'>,
): AgentWorkMessage => workMessage({ author: { kind: 'me', name: 'Jana Ukážková' }, ...input });

export const workStep = (
  input: Partial<AgentWorkStep> & Pick<AgentWorkStep, 'id'>,
): AgentWorkStep => ({
  kind: 'step',
  at: '2026-12-29T09:20:00.000Z',
  label: 'Prečítal 12 úloh',
  detail: null,
  state: 'done',
  ...input,
});

export const workDocument = (
  input: Partial<AgentWorkDocumentCard> = {},
): AgentWorkDocumentCard => ({
  kind: 'document',
  id: 'document-report',
  key: 'report',
  title: 'Päť dodávateľov po oboch skúškach',
  excerpt: '#### Koho osloviť ako prvého\n\n**Odporúčam začať miestnou pražiarňou.** Dodá do dňa.',
  at: '2026-12-29T09:31:00.000Z',
  ...input,
});

export const ASSIGNMENT_ID = '22222222-2222-4222-8222-222222222222';

const ASSIGNMENT = [
  'Porovnaj piatich dodávateľov kávy pre kanceláriu. Zaujíma ma cena, rýchlosť dodania a chuť.',
  'Pri každom napíš, čo je jeho hlavná výhoda a kde má slabinu. Nezabudni na cenu dopravy pri menšej objednávke a na to, či sa dá odber kedykoľvek zrušiť bez poplatku.',
  'Výsledok ulož ako dokument a v komentári napíš jednu vetu s odporúčaním.',
  'Ak bude chýbať cenník, napíš dodávateľovi a počkaj najviac dva dni na odpoveď.',
].join('\n\n');

export const paperclipDetail = (input: Partial<AgentWorkDetail> = {}): AgentWorkDetail =>
  agentWorkDetail({
    title: PAPERCLIP_TITLE,
    state: 'needsMe',
    code: 'UKA-12',
    priority: 'Vysoká',
    agent: { id: 'agent-1', name: 'Analytik', state: 'paused', canResume: true },
    entries: [
      myMessage({ id: ASSIGNMENT_ID, at: '2026-12-29T09:00:00.000Z', markdown: ASSIGNMENT }),
      workMessage({
        id: 'comment-1',
        markdown:
          'Porovnanie piatich dodávateľov je uložené a overené. Odporúčam začať miestnou pražiarňou, má najlepší pomer ceny a rýchlosti dodania.',
      }),
      workDocument(),
    ],
    requests: [{ kind: 'review', id: 'review-1' }],
    ...input,
  });

export const hermesDetail = (input: Partial<AgentWorkDetail> = {}): AgentWorkDetail =>
  agentWorkDetail({
    ref: HERMES_WORK,
    title: HERMES_TITLE,
    state: 'needsMe',
    place: 'default',
    entries: [
      myMessage({
        id: 'ask-1',
        at: '2026-12-29T09:18:00.000Z',
        markdown: 'Pozri, čo mám otvorené, a zoraď to podľa dôležitosti.',
      }),
      workStep({ id: 'step-1', detail: 'GET /issues?state=open' }),
      workMessage({
        id: 'answer-1',
        author: { kind: 'agent', name: 'Hermes' },
        at: '2026-12-29T09:21:00.000Z',
        markdown:
          'Tri úlohy by som riešil ako prvé:\n\n1. **Oprava prihlásenia** - termín je v pondelok.\n2. **Export objednávok** - čaká na tvoju odpoveď.\n3. **Nové filtre** - dá sa začať hneď.\n\nOstatné počkajú do budúceho týždňa.',
      }),
    ],
    ...input,
  });

export const workOverview = (): AgentOverview => [
  agentSnapshot({
    source: 'hermes',
    runs: [
      agentRun({
        source: 'hermes',
        id: 'session-1',
        title: HERMES_TITLE,
        state: 'needsMe',
        project: 'default',
        work: HERMES_WORK,
      }),
      agentRun({
        source: 'hermes',
        id: 'session-2',
        title: OTHER_HERMES_TITLE,
        state: 'done',
        project: 'default',
        work: OTHER_HERMES_WORK,
      }),
    ],
  }),
  agentSnapshot({
    source: 'paperclip',
    runs: [
      agentRun({
        source: 'paperclip',
        id: 'issue-1',
        title: PAPERCLIP_TITLE,
        state: 'needsMe',
        project: 'Ukážková firma',
        url: null,
        updatedAt: '2026-12-29T09:00:00.000Z',
        work: PAPERCLIP_WORK,
      }),
      agentRun({
        source: 'paperclip',
        id: 'issue-2',
        title: OTHER_PAPERCLIP_TITLE,
        state: 'needsMe',
        project: 'Ukážková firma',
        url: null,
        updatedAt: '2026-12-29T10:00:00.000Z',
        work: OTHER_PAPERCLIP_WORK,
      }),
    ],
  }),
];

export const workStub = (...details: readonly AgentWorkDetail[]) => {
  const agents = new AgentBridgeStub();
  agents.overview = workOverview();
  agents.setup = {
    config: {
      ...agents.setup.config,
      hermes: { baseUrl: 'https://hermes.example.test', signInProvider: 'github' },
      paperclip: {
        connection: { kind: 'direct', baseUrl: 'https://paperclip.example.test' },
        webUrl: null,
      },
    },
    signIn: { ...agents.setup.signIn, hermes: { status: 'signedIn', expiresAt: null } },
  };
  const stub = new AgentWorkBridgeStub(agents.bridge);
  details.forEach((detail) => {
    stub.setDetail(detail);
  });
  return { agents, stub };
};
