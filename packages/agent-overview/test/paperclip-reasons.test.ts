import { describe, expect, it } from 'vitest';
import { reasonOf } from '../src/paperclip/paperclip-reasons';

describe('Paperclip reasons', () => {
  it.each([
    ['approval', 'Approval is pending a board decision.', 'Čaká na tvoje schválenie.'],
    [
      'issue_thread_interaction',
      'Questions need answers on an issue thread.',
      'Otázky v úlohe čakajú na odpoveď.',
    ],
    [
      'failed_run',
      'Run failed after automatic retries were exhausted.',
      'Beh zlyhal aj po automatických opakovaniach.',
    ],
    [
      'budget_alert',
      'Budget crossed the 85% warning threshold.',
      'Rozpočet prekročil hranicu 85 %.',
    ],
    [
      'blocker_attention',
      'Blocks 1 task and needs human attention.',
      'Blokuje 1 úlohu, vyžaduje pozornosť človeka.',
    ],
    [
      'blocker_attention',
      'Blocks 3 tasks; choose the next owner or action.',
      'Blokuje 3 úlohy, treba určiť, kto alebo čo bude ďalej.',
    ],
    [
      'blocker_attention',
      'Blocks 12 tasks and needs human attention.',
      'Blokuje 12 úloh, vyžaduje pozornosť človeka.',
    ],
  ])('says %s in Slovak: %s', (sourceKind, whyNow, reason) => {
    expect(reasonOf({ sourceKind, whyNow })).toBe(reason);
  });

  it('describes a known kind whose wording changed or is missing', () => {
    expect(reasonOf({ sourceKind: 'review', whyNow: 'Reworded in a later version.' })).toBe(
      'Úloha čaká na kontrolu.',
    );
    expect(reasonOf({ sourceKind: 'failed_run', whyNow: null })).toBe('Beh zlyhal.');
  });

  it('keeps an unknown kind and a hand-written unblock step as they are', () => {
    expect(reasonOf({ sourceKind: 'new_kind', whyNow: 'Something new.' })).toBe('Something new.');
    expect(reasonOf({ sourceKind: 'blocker_attention', whyNow: 'Doplň prístup k API' })).toBe(
      'Doplň prístup k API',
    );
    expect(reasonOf({ sourceKind: 'new_kind', whyNow: null })).toBeNull();
  });
});
