import type { PaperclipCard } from './paperclip-schemas';

const TEXTS: ReadonlyMap<string, string> = new Map([
  ['Approval is pending a board decision.', 'Čaká na tvoje schválenie.'],
  ['Confirmation requested on an issue thread.', 'Úloha čaká na potvrdenie.'],
  ['Selection confirmation requested on an issue thread.', 'Úloha čaká na potvrdenie výberu.'],
  ['Questions need answers on an issue thread.', 'Otázky v úlohe čakajú na odpoveď.'],
  ['Suggested tasks need a decision on an issue thread.', 'Navrhnuté úlohy čakajú na rozhodnutie.'],
  ['Item verdicts need a decision on an issue thread.', 'Položky v úlohe čakajú na posúdenie.'],
  ['Interaction needs a decision on an issue thread.', 'Úloha čaká na rozhodnutie.'],
  ['An agent decision is waiting for a board response.', 'Agent čaká na tvoje rozhodnutie.'],
  ['Join request is pending approval.', 'Žiadosť o pripojenie čaká na schválenie.'],
  ['Recovery action escalated to a human owner.', 'Obnova úlohy bola eskalovaná na človeka.'],
  ['Recovery action is assigned to a human owner.', 'Obnova úlohy je pridelená človeku.'],
  [
    'Issue is in review without a maintained reviewer, interaction, approval, monitor, run, wake, or recovery path.',
    'Kontrola úlohy stojí, nikto na nej nepracuje.',
  ],
  [
    'Issue is in review with a linked pending approval.',
    'Úloha je na kontrole a čaká na schválenie.',
  ],
  [
    'Issue is in review and the current execution participant is a user.',
    'Úloha je na kontrole a na rade je človek.',
  ],
  ['Issue is in review and assigned to a user.', 'Úloha je na kontrole a je pridelená človeku.'],
  [
    'Run failed after automatic retries were exhausted.',
    'Beh zlyhal aj po automatických opakovaniach.',
  ],
  ['Budget hard stop was reached.', 'Rozpočet je vyčerpaný, práca je zastavená.'],
  ['Budget crossed the 85% warning threshold.', 'Rozpočet prekročil hranicu 85 %.'],
  [
    'Agent is in error status and needs operator action or dismissal.',
    'Agent je v chybovom stave a čaká na zásah.',
  ],
]);

const KINDS: ReadonlyMap<string, string> = new Map([
  ['approval', 'Čaká na schválenie.'],
  ['decision', 'Čaká na rozhodnutie.'],
  ['issue_thread_interaction', 'Úloha čaká na odpoveď.'],
  ['join_request', 'Žiadosť o pripojenie čaká na schválenie.'],
  ['recovery_action', 'Obnova úlohy čaká na človeka.'],
  ['productivity_review', 'Čaká na posúdenie produktivity.'],
  ['review', 'Úloha čaká na kontrolu.'],
  ['failed_run', 'Beh zlyhal.'],
  ['budget_alert', 'Rozpočet vyžaduje pozornosť.'],
  ['agent_error_alert', 'Agent je v chybovom stave.'],
]);

const BLOCKS =
  /^Blocks (\d+) tasks?(?: and needs human attention|; choose the next owner or action)\.$/;
const NEEDS_ATTENTION = 'and needs human attention.';

const blockedTasks = (count: number): string => {
  if (count === 1) {
    return '1 úlohu';
  }
  return count >= 2 && count <= 4 ? `${String(count)} úlohy` : `${String(count)} úloh`;
};

const blockerReason = (text: string): string | null => {
  const count = BLOCKS.exec(text)?.[1];
  if (count === undefined) {
    return null;
  }
  const isAlone = Number(count) === 0;
  const subject = isAlone ? 'Úloha je zablokovaná' : `Blokuje ${blockedTasks(Number(count))}`;
  const next = text.endsWith(NEEDS_ATTENTION)
    ? 'vyžaduje pozornosť človeka'
    : 'treba určiť, kto alebo čo bude ďalej';
  return `${subject}, ${next}.`;
};

export const reasonOf = ({
  sourceKind,
  whyNow,
}: Pick<PaperclipCard, 'sourceKind' | 'whyNow'>): string | null => {
  const text = whyNow?.trim() ?? '';
  const known = TEXTS.get(text) ?? blockerReason(text) ?? KINDS.get(sourceKind) ?? text;
  return known === '' ? null : known;
};
