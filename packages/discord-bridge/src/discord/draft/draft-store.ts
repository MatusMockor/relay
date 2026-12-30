import { randomBytes } from 'node:crypto';
import type { Clock } from '@relay/agent-launch';
import type { FolderLoad } from '../projects/project-adding';
import type { DraftChange, LaunchDraft } from './launch-draft';

export const DRAFT_TTL_MS = 14 * 60 * 1_000;

const DRAFT_ID_BYTES = 12;

export type DraftSource = Pick<
  LaunchDraft,
  'container' | 'preferenceContainerId' | 'messages' | 'selectedMessages'
>;

export class DraftStore {
  private readonly drafts = new Map<string, LaunchDraft>();

  constructor(
    private readonly clock: Clock,
    private readonly signInAdvice: string,
  ) {}

  create(source: DraftSource): LaunchDraft {
    this.dropExpired();
    const draft: LaunchDraft = {
      ...source,
      id: randomBytes(DRAFT_ID_BYTES).toString('base64url'),
      revision: 1,
      attempt: 1,
      expiresAt: this.clock.now().getTime() + DRAFT_TTL_MS,
      remember: false,
      isUnsettled: false,
      earlier: null,
      load: null,
      loadFailure: null,
      picker: null,
      adding: null,
      folderLoad: null,
      signInAdvice: this.signInAdvice,
      phase: { name: 'choosing' },
    };
    this.drafts.set(draft.id, draft);
    return draft;
  }

  find(id: string): LaunchDraft | null {
    this.dropExpired();
    return this.drafts.get(id) ?? null;
  }

  update(id: string, change: DraftChange): LaunchDraft | null {
    const draft = this.drafts.get(id);
    if (draft === undefined) {
      return null;
    }
    const changed = { ...change(draft), revision: draft.revision + 1 };
    this.drafts.set(id, changed);
    return changed;
  }

  restore(draft: LaunchDraft): void {
    if (this.drafts.has(draft.id)) {
      const picker = draft.picker && { ...draft.picker, pendingEnvironmentId: null };
      this.drafts.set(draft.id, { ...draft, load: null, folderLoad: null, picker });
    }
  }

  beginLoad(id: string): symbol {
    const load = Symbol('load');
    const draft = this.drafts.get(id);
    if (draft !== undefined) {
      this.drafts.set(id, { ...draft, load, folderLoad: null });
    }
    return load;
  }

  finishLoad(id: string, load: symbol, change: DraftChange): void {
    const draft = this.drafts.get(id);
    if (draft?.load !== load || draft.phase.name !== 'choosing') {
      return;
    }
    this.update(id, (current) => ({ ...change(current), load: null }));
  }

  beginFolderLoad(id: string, environmentId: string): FolderLoad {
    const folderLoad = { environmentId };
    const draft = this.drafts.get(id);
    if (draft !== undefined) {
      this.drafts.set(id, { ...draft, folderLoad });
    }
    return folderLoad;
  }

  finishFolderLoad(id: string, load: FolderLoad, change: DraftChange): void {
    const draft = this.drafts.get(id);
    const isCurrent =
      draft?.folderLoad === load &&
      draft.phase.name === 'choosing' &&
      draft.picker?.choice.environmentId === load.environmentId;
    if (isCurrent) {
      this.update(id, (current) => ({ ...change(current), folderLoad: null }));
    }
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
