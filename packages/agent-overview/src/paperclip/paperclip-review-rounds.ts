import { toIso } from '../core/timestamp';
import type { PaperclipCards } from './paperclip-client';

const REVIEW = 'review';

export class PaperclipReviewRounds {
  private readonly companies = new Map<string, ReadonlyMap<string, string>>();

  follow(companyId: string, { cards, isComplete }: PaperclipCards): ReadonlyMap<string, string> {
    const before = this.companies.get(companyId) ?? new Map<string, string>();
    const open = cards.flatMap(({ sourceKind, subject, activityAt }): [string, string][] =>
      sourceKind === REVIEW && subject.id
        ? [[subject.id, before.get(subject.id) ?? toIso(activityAt)]]
        : [],
    );
    const rounds = new Map([...(isComplete ? [] : before), ...open]);
    this.companies.set(companyId, rounds);
    return rounds;
  }

  keepOnly(companyIds: ReadonlySet<string>): void {
    [...this.companies.keys()]
      .filter((companyId) => !companyIds.has(companyId))
      .forEach((companyId) => {
        this.companies.delete(companyId);
      });
  }
}
