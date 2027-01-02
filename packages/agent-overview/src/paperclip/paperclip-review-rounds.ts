import { toIso } from '../core/timestamp';
import type { PaperclipCards } from './paperclip-client';
import type { PaperclipCard } from './paperclip-schemas';
import { issueIdOfCard } from './paperclip-work-ref';

const REVIEW = 'review';
const FOR_APPROVAL = 'Issue is in review with a linked pending approval.';

const isOnlyForApproval = (
  { subject, whyNow }: PaperclipCard,
  approved: ReadonlySet<string | null>,
): boolean =>
  whyNow?.trim() === FOR_APPROVAL &&
  !subject.metadata?.assigneeUserId &&
  approved.has(subject.id ?? null);

export class PaperclipReviewRounds {
  private readonly companies = new Map<string, ReadonlyMap<string, string>>();

  follow(companyId: string, { cards, isComplete }: PaperclipCards): ReadonlyMap<string, string> {
    const before = this.companies.get(companyId) ?? new Map<string, string>();
    const approved = new Set(
      cards.filter(({ sourceKind }) => sourceKind === 'approval').map(issueIdOfCard),
    );
    const open = cards.flatMap((card): [string, string][] => {
      const { id } = card.subject;
      if (card.sourceKind !== REVIEW || !id) {
        return [];
      }
      const known = before.get(id);
      if (known === undefined && isOnlyForApproval(card, approved)) {
        return [];
      }
      return [[id, known ?? toIso(card.activityAt)]];
    });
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
