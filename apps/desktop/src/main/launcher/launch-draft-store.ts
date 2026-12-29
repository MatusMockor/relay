import { NotFoundError } from '@relay/engine';
import { LaunchDraft } from './launch-draft';
import type { LaunchSource } from './source/launch-source';

const MAX_DRAFTS = 20;

export class LaunchDraftStore {
  private readonly drafts = new Map<string, LaunchDraft>();

  constructor(private readonly createId: () => string) {}

  open(source: LaunchSource): LaunchDraft {
    const draft = new LaunchDraft(this.createId(), source);
    this.drafts.set(draft.id, draft);
    this.dropOldest();
    return draft;
  }

  require(id: string): LaunchDraft {
    const draft = this.drafts.get(id);
    if (draft === undefined) {
      throw new NotFoundError('Launch draft', id);
    }
    return draft;
  }

  private dropOldest(): void {
    const [oldest] = this.drafts.keys();
    if (this.drafts.size <= MAX_DRAFTS || oldest === undefined) {
      return;
    }
    this.drafts.delete(oldest);
  }
}
