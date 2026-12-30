import { describeError, MailClientError } from '@relay/client';
import type { LauncherFailure, LaunchProjectOption } from '@relay/shared';

export const LAUNCHER_TITLE = 'Skontrolovať v kóde';

export const CANCEL_LABEL = 'Zrušiť';

const LOAD_FAILURES: Readonly<Record<LauncherFailure['reason'], string>> = {
  'sign-in-required': 'Relay nie je prihlásený do T3 Code alebo prihlásenie vypršalo.',
  'machine-offline': 'Vybraný stroj je offline. Zapni ho alebo vyber iný.',
  'machine-expired': 'Prepojenie s vybraným strojom vypršalo. Obnov ho v T3 Code alebo vyber iný.',
  'project-missing': 'Projekt sa na vybranom stroji nenašiel.',
  'folder-missing': 'Priečinok sa vo vybranom projekte nenašiel.',
  'folder-required': 'Projekt má viac repozitárov, treba vybrať konkrétny priečinok.',
  'agent-unavailable': 'Na vybranom stroji nie je dostupný žiadny agent.',
  'access-denied': 'Prihlásenie do T3 Code nemá oprávnenie čítať tieto údaje.',
  uncertain: 'Zoznam sa nepodarilo načítať.',
  unavailable: 'Zoznam z T3 Code sa nepodarilo načítať. Skús to znova o chvíľu.',
};

export const UNSETTLED_TEXT =
  'Toto zadanie možno už beží. Nepodarilo sa potvrdiť, či vlákno vzniklo. Over to znova alebo sa pozri do T3 Code. „Spustiť aj tak“ vytvorí ďalšie vlákno.';

export const ALREADY_STARTED_TEXT = 'Z tejto správy už vzniklo vlákno.';

export const CHOICE_NOT_SAVED = 'Voľbu sa nepodarilo zapamätať.';

const LAUNCH_FAILURES: Readonly<Record<LauncherFailure['reason'], string>> = {
  'sign-in-required':
    'Vlákno nevzniklo. Relay nie je prihlásený do T3 Code alebo prihlásenie vypršalo.',
  'machine-offline': 'Vlákno nevzniklo, vybraný stroj je offline. Zapni ho alebo vyber iný.',
  'machine-expired':
    'Vlákno nevzniklo, prepojenie s vybraným strojom vypršalo. Obnov ho v T3 Code alebo vyber iný.',
  'project-missing': 'Vlákno nevzniklo, projekt sa na vybranom stroji nenašiel. Vyber iný projekt.',
  'folder-missing':
    'Vlákno nevzniklo, vybraný priečinok sa v projekte nenašiel. Obnov projekty a vyber iný.',
  'folder-required':
    'Vlákno nevzniklo. Projekt má viac repozitárov a oprava potrebuje jeden z nich. Vyber konkrétny priečinok.',
  'agent-unavailable':
    'Vlákno nevzniklo, vybraný agent alebo model nie je dostupný. Vyber iného agenta.',
  'access-denied': 'Vlákno nevzniklo, prihlásenie do T3 Code nemá oprávnenie na túto akciu.',
  uncertain: UNSETTLED_TEXT,
  unavailable: 'Vlákno sa nepodarilo spustiť. Skús to znova o chvíľu.',
};

const withDetail = (text: string, { reason, detail }: LauncherFailure): string =>
  reason === 'unavailable' && detail !== '' ? `${text} ${detail}` : text;

export const loadFailureText = (failure: LauncherFailure): string =>
  withDetail(LOAD_FAILURES[failure.reason], failure);

export const launchFailureText = (failure: LauncherFailure): string =>
  withDetail(LAUNCH_FAILURES[failure.reason], failure);

export const errorText = (error: unknown): string =>
  error instanceof MailClientError && error.code === 'not_found'
    ? 'Tento výber už neplatí. Zavri okno a otvor ho znova.'
    : describeError(error);

export const startedText = (project: Pick<LaunchProjectOption, 'isScratch' | 'title'>): string =>
  project.isScratch ? 'Vlákno beží bez projektu.' : `Vlákno beží v projekte ${project.title}.`;
