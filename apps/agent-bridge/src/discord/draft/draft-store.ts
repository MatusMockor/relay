import { randomBytes } from 'node:crypto';
import type { Clock } from '@relay/agent-launch';
import type { LaunchDraft } from './launch-draft';

export const DRAFT_TTL_MS = 14 * 60 * 1_000;

const DRAFT_ID_BYTES = 12;

export type DraftSource = Pick<
  LaunchDraft,
  'container' | 'preferenceContainerId' | 'messages' | 'selectedMessages'
>;

export class DraftStore {
  private readonly drafts = new Map<string, LaunchDraft>();

  constructor(private readonly clock: Clock) {}

  create(source: DraftSource): LaunchDraft {
    this.dropExpired();
    const draft: LaunchDraft = {
      ...source,
      id: randomBytes(DRAFT_ID_BYTES).toString('base64url'),
      expiresAt: this.clock.now().getTime() + DRAFT_TTL_MS,
      remember: false,
      picker: null,
      phase: { name: 'choosing' },
    };
    this.drafts.set(draft.id, draft);
    return draft;
  }

  find(id: string): LaunchDraft | null {
    this.dropExpired();
    return this.drafts.get(id) ?? null;
  }

  update(id: string, change: (draft: LaunchDraft) => LaunchDraft): LaunchDraft | null {
    const draft = this.drafts.get(id);
    if (draft === undefined) {
      return null;
    }
    const changed = change(draft);
    this.drafts.set(id, changed);
    return changed;
  }

  private dropExpired(): void {
    const now = this.clock.now().getTime();
    for (const [id, { expiresAt }] of this.drafts) {
      if (expiresAt <= now) {
        this.drafts.delete(id);
      }
    }
  }
}
