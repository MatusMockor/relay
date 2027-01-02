import { AgentSourceError } from '../../core/agent-source-error';
import { ownEntry } from './own-entry';
import { AgentWorkError } from '../../work/agent-work-error';

const NOT_FOUND = 'Rozhovor sa v Hermes nenašiel.';

const MESSAGES: Readonly<Record<string, string>> = {
  not_found: NOT_FOUND,
  permission_denied: 'Hermes túto akciu tvojmu účtu nedovolil.',
  profile_mismatch: 'Rozhovor patrí inému profilu Hermes.',
  admission_conflict:
    'Hermes už správu s týmto označením má, no s iným obsahom. Skontroluj rozhovor.',
  session_read_only: 'Tento rozhovor sa dá v Hermes iba čítať.',
  cron_session_read_only: 'Rozhovor naplánovanej úlohy sa dá iba čítať.',
  session_busy: 'Hermes je práve zaneprázdnený. Skús to znova o chvíľu.',
  queue_full: 'Hermes má plný rad správ. Skús to znova o chvíľu.',
  history_moved: 'História rozhovoru sa medzitým zmenila. Otvor ho znova.',
  not_waiting: 'Hermes už na túto odpoveď nečaká.',
  stale_generation: 'Hermes medzitým túto prácu ukončil.',
  runtime_draining: 'Hermes sa práve reštartuje. Skús to znova o chvíľu.',
  runtime_retired: 'Hermes sa práve reštartuje. Skús to znova o chvíľu.',
  storage_unavailable: 'Hermes teraz nevie uložiť zmeny.',
};

export class HermesRefusal extends AgentWorkError {
  readonly isUnexplained: boolean;

  constructor(readonly code: string | null) {
    super(
      code === 'not_found' ? 'notFound' : 'refused',
      ownEntry(MESSAGES, code) ?? 'Hermes túto požiadavku odmietol.',
    );
    this.name = 'HermesRefusal';
    this.isUnexplained = code === null;
  }
}

export class HermesLostReply extends AgentSourceError {
  constructor() {
    super('offline', 'Spojenie s Hermes sa prerušilo.');
    this.name = 'HermesLostReply';
  }
}

export class HermesUnsent extends AgentSourceError {
  constructor(message = 'Hermes nie je dostupný.') {
    super('offline', message);
    this.name = 'HermesUnsent';
  }
}

export class HermesGatewayDown extends HermesUnsent {
  constructor() {
    super('Hermes je dostupný, ale jeho agenti nebežia. Spusti v Hermes bránu.');
    this.name = 'HermesGatewayDown';
  }
}

export const isRefusal = (error: unknown, ...codes: readonly string[]): boolean =>
  error instanceof HermesRefusal && codes.includes(error.code ?? '');
