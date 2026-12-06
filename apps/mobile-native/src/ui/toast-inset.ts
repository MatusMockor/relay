import { create } from 'zustand';

interface ToastInsetState {
  readonly tabBar: number;
  readonly setTabBar: (height: number) => void;
}

export const useToastInset = create<ToastInsetState>((set) => ({
  tabBar: 0,
  setTabBar: (tabBar) => {
    set({ tabBar });
  },
}));
