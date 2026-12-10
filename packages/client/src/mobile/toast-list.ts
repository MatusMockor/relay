export interface ToastAction {
  readonly label: string;
  readonly about: string;
  readonly run: () => void;
}

export interface ToastEntry {
  readonly id: number;
  readonly message: string;
  readonly action: ToastAction | null;
  readonly key: string | null;
  readonly pinned: boolean;
}

export type ToastList = readonly ToastEntry[];

const MAX_WITH_ACTION = 3;

export const findPlain = (toasts: ToastList): ToastEntry | undefined =>
  toasts.find(({ action, pinned }) => action === null && !pinned);

const isReplaced = (shown: ToastEntry, next: ToastEntry): boolean =>
  (next.key !== null && shown.key === next.key) ||
  (next.action === null && shown.action === null && !shown.pinned);

const makeRoom = (toasts: ToastList, next: ToastEntry): ToastList => {
  const withAction = toasts.filter(({ action }) => action !== null);
  if (next.action === null || withAction.length < MAX_WITH_ACTION) {
    return toasts;
  }
  const oldest = withAction.find(({ pinned }) => !pinned);
  return toasts.filter((shown) => shown !== oldest);
};

export const addToast = (toasts: ToastList, next: ToastEntry): ToastList => [
  ...makeRoom(
    toasts.filter((shown) => !isReplaced(shown, next)),
    next,
  ),
  next,
];
