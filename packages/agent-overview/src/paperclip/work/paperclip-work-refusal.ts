import { AgentSourceError } from '../../core/agent-source-error';
import type { HttpReply } from '../../http/http-transport';
import { parseJson } from '../../http/parse-reply';
import { AgentWorkError } from '../../work/agent-work-error';
import { PaperclipErrorSchema } from './paperclip-work-schemas';

const REASON_LIMIT = 300;

const OUTDATED_REASONS: readonly (readonly [RegExp, string])[] = [
  [/already been resolved|no longer a stalled review/i, 'Medzitým sa to už vyriešilo.'],
  [/has been superseded|target is stale/i, 'Otázka už neplatí, agent ju medzitým nahradil.'],
];

const KNOWN_REASONS: readonly (readonly [RegExp, string])[] = [
  [/^task is paused/i, 'Úloha je v Paperclipe pozastavená. Najprv ju tam spusti.'],
  [/issue is closed/i, 'Úloha je už uzavretá.'],
  [/only the (?:escalated|active) review/i, 'O tejto úlohe teraz rozhoduje niekto iný.'],
  [/^attachment is empty/i, 'Súbor je prázdny.'],
  [/unresolved blockers/i, 'Úloha čaká na inú úlohu, ktorá ju blokuje.'],
];

const KNOWN_CODES: Readonly<Record<string, string>> = {
  review_policy_denied: 'Pravidlá tejto úlohy ti nedovoľujú ju schváliť.',
};

export const refused = (message: string, cause?: unknown): AgentWorkError =>
  new AgentWorkError('refused', message, { cause });

export const changed = (message: string, cause?: unknown): AgentWorkError =>
  new AgentWorkError('changed', message, { cause });

export const notFound = (message = 'Úloha v Paperclipe už neexistuje.'): AgentWorkError =>
  new AgentWorkError('notFound', message);

export const readFailure = ({ status }: HttpReply): AgentSourceError => {
  if (status === 401 || status === 403) {
    return new AgentSourceError('signInRequired', 'Paperclip toto spojenie nepovolil.');
  }
  if (status === 404) {
    return notFound();
  }
  return new AgentSourceError('offline', `Paperclip odpovedal chybou ${String(status)}.`);
};

const asSentence = (text: string): string => (/[.!?]$/.test(text) ? text : `${text}.`);

export const writeFailure = (reply: HttpReply): AgentSourceError => {
  const { data } = PaperclipErrorSchema.safeParse(parseJson(reply.text));
  const explain = (reasons: typeof KNOWN_REASONS): string | undefined =>
    reasons.find(([pattern]) => pattern.test(data?.error ?? ''))?.[1];
  const outdated = explain(OUTDATED_REASONS);
  if (outdated !== undefined) {
    return changed(outdated);
  }
  const known = KNOWN_CODES[data?.code ?? ''] ?? explain(KNOWN_REASONS);
  if (known !== undefined) {
    return refused(known);
  }
  if (reply.status === 401) {
    return new AgentSourceError('signInRequired', 'Paperclip toto spojenie nepovolil.');
  }
  if (reply.status === 404) {
    return notFound('V Paperclipe to už neexistuje.');
  }
  if (data === undefined) {
    return refused(`Paperclip to odmietol chybou ${String(reply.status)}.`);
  }
  return refused(`Paperclip to odmietol: ${asSentence(data.error.slice(0, REASON_LIMIT))}`);
};
