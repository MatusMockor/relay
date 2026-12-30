import { describe, expect, it } from 'vitest';
import { layoutOf, MIN_MIDDLE } from '../src/features/shell/layout-model';
import {
  AGENTS,
  chatWorkspaceFolder,
  DISCORD_HOME,
  type Folder,
  INBOX,
  NEXT,
  SOURCES,
} from '../src/state/folders';
import { INITIAL_UI, type UiState } from '../src/state/ui-store';
import { demoChatIds } from '@relay/client/demo';

const at = (folder: Folder, state: Partial<UiState> = {}): UiState => ({
  ...INITIAL_UI,
  folder,
  ...state,
});

const FOLDERS: readonly (readonly [string, Folder])[] = [
  ['Na rade', NEXT],
  ['agents', AGENTS],
  ['mail', INBOX],
  ['Slack', chatWorkspaceFolder(demoChatIds.acme)],
  ['Discord', DISCORD_HOME],
  ['sources', SOURCES],
];

describe('layoutOf', () => {
  it.each(FOLDERS)('keeps the left panel and drops the right one at 728 px in %s', (_, folder) => {
    const layout = layoutOf(728, at(folder));
    expect(layout).toMatchObject({ narrow: true, leftVisible: true, rightPanel: 0 });
    expect(728 - layout.sidebar).toBeGreaterThanOrEqual(MIN_MIDDLE);
  });

  it.each([
    ['Na rade', NEXT, true],
    ['agents', AGENTS, true],
    ['mail', INBOX, true],
    ['Slack', chatWorkspaceFolder(demoChatIds.acme), false],
    ['Discord', DISCORD_HOME, false],
    ['sources', SOURCES, false],
  ] as const)('opens the right panel in %s of a wide window: %s', (_, folder, open) => {
    expect(layoutOf(1440, at(folder)).rightPanel > 0).toBe(open);
  });

  it('shows the asked detail instead of the left panel when both do not fit', () => {
    const layout = layoutOf(728, at(NEXT, { rightNarrow: 'next' }));
    expect(layout.leftVisible).toBe(false);
    expect(layout.rightPanel).toBeGreaterThan(0);
    expect(728 - layout.rightPanel).toBeGreaterThanOrEqual(MIN_MIDDLE);
  });

  it('forgets a detail asked in another kind of view', () => {
    expect(layoutOf(728, at(AGENTS, { rightNarrow: 'next' })).rightPanel).toBe(0);
  });

  it.each([720, 860, 1000, 1024, 1200, 1440])('never squeezes the middle at %s px', (viewport) => {
    const widths = { sidebar: 360, rightPanel: 520 };
    const { sidebar, rightPanel } = layoutOf(viewport, at(NEXT, { widths }));
    expect(viewport - sidebar - rightPanel).toBeGreaterThanOrEqual(MIN_MIDDLE);
  });

  it('respects a left panel hidden by the owner', () => {
    expect(layoutOf(1440, at(NEXT, { leftUser: false }))).toMatchObject({
      leftVisible: false,
      sidebar: 0,
    });
  });
});
