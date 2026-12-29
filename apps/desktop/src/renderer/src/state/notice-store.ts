import { create } from 'zustand';

export interface NoticeAction {
  readonly label: string;
  readonly run: () => void;
}

export interface Notice {
  readonly message: string;
  readonly action?: NoticeAction;
}

export interface NoticeEntry extends Notice {
  readonly id: number;
}

interface NoticeState {
  readonly notices: readonly NoticeEntry[];
}

export const useNoticeStore = create<NoticeState>(() => ({ notices: [] }));

let sequence = 0;

export const showNotice = (notice: Notice): void => {
  sequence += 1;
  const entry = { ...notice, id: sequence };
  useNoticeStore.setState(({ notices }) => ({ notices: [...notices, entry] }));
};

export const dismissNotice = (id: number): void => {
  useNoticeStore.setState(({ notices }) => ({
    notices: notices.filter((notice) => notice.id !== id),
  }));
};

export const resetNotices = (): void => {
  useNoticeStore.setState({ notices: [] });
};
