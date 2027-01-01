import type { AgentWorkRequest } from '@relay/shared/domain';
import type { HermesAsk } from './hermes-work-frames';
import { ownEntry } from './own-entry';
import {
  HermesClarifyAskSchema,
  type HermesPrompt,
  HermesPromptSchema,
  type HermesSnapshot,
} from './hermes-work-schemas';

const TEXT_LIMIT = 100_000;
const LABEL_LIMIT = 2_000;

const WINDOW_ASKS = new Set([
  'terminal.read',
  'preview.read',
  'preview.act',
  'window.read',
  'theme.apply',
  'theme.pick',
  'tour',
]);

const ELSEWHERE: Readonly<Record<string, string>> = {
  sudo: 'Hermes potrebuje heslo správcu. Zadaj ho priamo v Hermes.',
  secret: 'Hermes potrebuje tajný údaj. Zadaj ho priamo v Hermes.',
  'vault.unlock_prompt': 'Hermes potrebuje odomknúť trezor. Urob to priamo v Hermes.',
  'vault.save_login': 'Hermes chce uložiť prihlásenie. Rozhodni o tom priamo v Hermes.',
  'vault.code': 'Hermes potrebuje overovací kód. Zadaj ho priamo v Hermes.',
};
const RECOMMENDED = / \(Recommended\)$/;
const UNKNOWN = 'Hermes na niečo čaká. Vyrieš to priamo v Hermes.';

export interface QuestionShape {
  readonly question: string;
  readonly choices: readonly string[];
  readonly isMulti: boolean;
}

export type HermesOpenRequest =
  | { readonly kind: 'approval'; readonly view: AgentWorkRequest; readonly prompt: HermesPrompt }
  | {
      readonly kind: 'clarify';
      readonly view: AgentWorkRequest;
      readonly prompt: HermesPrompt;
      readonly question: QuestionShape;
    }
  | {
      readonly kind: 'ask';
      readonly view: AgentWorkRequest;
      readonly askId: string;
      readonly questionId: string;
      readonly question: QuestionShape;
    }
  | { readonly kind: 'elsewhere'; readonly view: AgentWorkRequest };

const elsewhere = (id: string, text: string): HermesOpenRequest => ({
  kind: 'elsewhere',
  view: { kind: 'elsewhere', id, text },
});

const labelOf = (choice: string): string =>
  choice.replace(RECOMMENDED, ' (odporúčané)').slice(0, LABEL_LIMIT);

const questionView = (id: string, { question, choices, isMulti }: QuestionShape) => ({
  kind: 'question' as const,
  id,
  text: question.slice(0, TEXT_LIMIT),
  options: choices
    .slice(0, 200)
    .map((choice, index) => ({ id: String(index), label: labelOf(choice) })),
  allowsText: true,
  multiple: isMulti,
});

const isPlain = ({ choices, edit }: HermesPrompt): boolean =>
  !edit && ['once', 'deny'].every((choice) => choices?.includes(choice) === true);

const ofPrompt = (prompt: HermesPrompt): HermesOpenRequest => {
  const id = `${prompt.kind}:${prompt.prompt_id}`;
  if (prompt.kind === 'clarify') {
    const question = {
      question: prompt.question ?? '',
      choices: prompt.choices ?? [],
      isMulti: prompt.multi_select === true,
    };
    return { kind: 'clarify', view: questionView(id, question), prompt, question };
  }
  const text = prompt.description?.trim() || 'Hermes žiada o povolenie.';
  const command = prompt.command?.trim() ?? '';
  if (!isPlain(prompt) || command === '' || Math.max(text.length, command.length) > TEXT_LIMIT) {
    return elsewhere(id, 'Hermes žiada o povolenie. Rozhodni o ňom priamo v Hermes.');
  }
  return {
    kind: 'approval',
    view: { kind: 'permission', id, text, command },
    prompt,
  };
};

const ofAsk = (ask: HermesAsk): HermesOpenRequest | null => {
  if (WINDOW_ASKS.has(ask.method)) {
    return null;
  }
  const clarify = ask.method === 'clarify' ? HermesClarifyAskSchema.safeParse(ask.params) : null;
  if (clarify?.success !== true || clarify.data.owner) {
    return elsewhere(`ask:${ask.id}`, ownEntry(ELSEWHERE, ask.method) ?? UNKNOWN);
  }
  const answers = clarify.data.answers ?? {};
  const open = clarify.data.questions.find(({ qid }) => !Object.hasOwn(answers, qid));
  if (open === undefined) {
    return null;
  }
  const question = {
    question: open.question,
    choices: open.choices ?? [],
    isMulti: open.multi_select === true,
  };
  return {
    kind: 'ask',
    view: questionView(`ask:${ask.id}:${open.qid}`, question),
    askId: ask.id,
    questionId: open.qid,
    question,
  };
};

export class RequestBook {
  private readonly prompts = new Map<string, HermesPrompt>();
  private readonly asks = new Map<string, HermesAsk>();

  static of(snapshot: HermesSnapshot): RequestBook {
    const book = new RequestBook();
    book.replace(snapshot);
    return book;
  }

  replace({ prompts, open_requests }: HermesSnapshot): void {
    this.prompts.clear();
    prompts.forEach((prompt) => this.prompts.set(prompt.prompt_id, prompt));
    this.reask(open_requests ?? []);
  }

  reask(asks: readonly HermesAsk[]): void {
    this.asks.clear();
    asks.forEach((ask) => this.asks.set(ask.id, ask));
  }

  clear(): void {
    this.prompts.clear();
    this.asks.clear();
  }

  add(ask: HermesAsk): void {
    this.asks.set(ask.id, ask);
  }

  apply(type: string, payload: Readonly<Record<string, unknown>>): void {
    if (type === 'approval.request' || type === 'clarify.request') {
      const prompt = HermesPromptSchema.safeParse(payload);
      if (prompt.success) {
        this.prompts.set(prompt.data.prompt_id, prompt.data);
      }
      return;
    }
    if (type === 'approval.settled' || type === 'clarify.settled') {
      this.prompts.delete(String(payload.prompt_id));
      return;
    }
    if (type === 'request.cancel') {
      this.asks.delete(String(payload.id));
      return;
    }
    if (type === 'message.complete') {
      this.prompts.clear();
    }
  }

  open(): HermesOpenRequest[] {
    return [
      ...[...this.prompts.values()].map(ofPrompt),
      ...[...this.asks.values()].flatMap((ask) => ofAsk(ask) ?? []),
    ];
  }
}
