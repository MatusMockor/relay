import type { RightPlace, RightTab, SourceRightPlace, UiState } from '../../state/ui-store';
import { rightPanelContentAt, type RightPanelContent } from './right-panel-content';

type PlaceState = Pick<UiState, 'folder' | 'openThreadId' | 'openConversationId'>;

export type RightPanelState = PlaceState &
  Pick<UiState, 'rightOpen' | 'rightTab' | 'rightOpenIn' | 'rightTabIn' | 'rightNarrow'>;

export interface RightPanelView {
  readonly place: RightPlace;
  readonly content: RightPanelContent;
  readonly open: boolean;
  readonly tab: RightTab;
}

const OPEN_AT_FIRST: Readonly<Record<SourceRightPlace, boolean>> = {
  next: true,
  agents: true,
  chat: false,
  discord: false,
  sources: false,
};

export const rightPlaceOf = (state: PlaceState): RightPlace => {
  if (state.openThreadId !== null) {
    return 'mail';
  }
  if (state.openConversationId !== null) {
    return 'chat';
  }
  const { kind } = state.folder;
  if (kind === 'chatWorkspace' || kind === 'chatConversation') {
    return 'chat';
  }
  if (kind === 'discord' || kind === 'discordHome') {
    return 'discord';
  }
  if (kind === 'agentRun') {
    return 'agents';
  }
  return kind === 'next' || kind === 'agents' || kind === 'sources' ? kind : 'mail';
};

const wantsOpen = (state: RightPanelState, place: RightPlace): boolean =>
  place === 'mail' ? state.rightOpen : (state.rightOpenIn[place] ?? OPEN_AT_FIRST[place]);

const tabAt = (state: RightPanelState, place: RightPlace, content: RightPanelContent): RightTab => {
  const tab = place === 'mail' ? state.rightTab : (state.rightTabIn[place] ?? 'contact');
  return content === 'none' && tab === 'contact' ? 'ai' : tab;
};

export const rightPanelOf = (state: RightPanelState, narrow: boolean): RightPanelView => {
  const place = rightPlaceOf(state);
  const content = rightPanelContentAt(state);
  return {
    place,
    content,
    open: narrow ? state.rightNarrow === place : wantsOpen(state, place),
    tab: tabAt(state, place, content),
  };
};

const withOpen = (state: UiState, open: boolean): Partial<UiState> => {
  const place = rightPlaceOf(state);
  return place === 'mail'
    ? { rightOpen: open }
    : { rightOpenIn: { ...state.rightOpenIn, [place]: open } };
};

const withNarrow = (state: UiState, open: boolean): Partial<UiState> => {
  if (!open) {
    return { rightNarrow: null };
  }
  return {
    rightNarrow: rightPlaceOf(state),
    leftUser: state.leftUser === true ? null : state.leftUser,
  };
};

export const rightPanelOpened = (
  state: UiState,
  narrow: boolean,
  open: boolean,
): Partial<UiState> => (narrow ? withNarrow(state, open) : withOpen(state, open));

export const rightTabOpened = (
  state: UiState,
  narrow: boolean,
  tab: RightTab,
): Partial<UiState> => {
  const { place, content } = rightPanelOf(state, narrow);
  if (tab === 'contact' && content === 'none') {
    return {};
  }
  return {
    ...rightPanelOpened(state, narrow, true),
    ...(place === 'mail'
      ? { rightTab: tab }
      : { rightTabIn: { ...state.rightTabIn, [place]: tab } }),
  };
};
