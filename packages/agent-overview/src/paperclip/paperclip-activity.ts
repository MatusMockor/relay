import type {
  PaperclipCard,
  PaperclipCompany,
  PaperclipFinishedRun,
  PaperclipIssue,
  PaperclipLiveRun,
} from './paperclip-schemas';

export interface PaperclipActivity {
  readonly company: PaperclipCompany;
  readonly cards: readonly PaperclipCard[];
  readonly live: readonly PaperclipLiveRun[];
  readonly finished: readonly PaperclipFinishedRun[];
  readonly issues: readonly PaperclipIssue[];
  readonly unresolvedIssues: ReadonlySet<string>;
  readonly reviews: ReadonlyMap<string, string>;
  readonly agentNames: ReadonlyMap<string, string>;
}

export interface PaperclipRunContext {
  readonly webUrl: string | null;
  readonly now: Date;
}
