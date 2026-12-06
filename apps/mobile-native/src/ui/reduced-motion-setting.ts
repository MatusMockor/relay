import { AccessibilityInfo, AppState } from 'react-native';

type Listener = () => void;

const listeners = new Set<Listener>();
const setting: { reduced: boolean | null; stop: (() => void) | null } = {
  reduced: null,
  stop: null,
};

const publish = (reduced: boolean): void => {
  if (setting.reduced === reduced) {
    return;
  }
  setting.reduced = reduced;
  listeners.forEach((listener) => {
    listener();
  });
};

const refresh = (): void => {
  AccessibilityInfo.isReduceMotionEnabled().then(publish, () => undefined);
};

const listen = (): (() => void) => {
  const changes = AccessibilityInfo.addEventListener('reduceMotionChanged', publish);
  const resumes = AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      refresh();
    }
  });
  refresh();
  return () => {
    changes.remove();
    resumes.remove();
  };
};

export const subscribeReducedMotion = (listener: Listener): (() => void) => {
  listeners.add(listener);
  setting.stop ??= listen();
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) {
      return;
    }
    setting.stop?.();
    setting.stop = null;
  };
};

export const reducedMotionSetting = (): boolean | null => setting.reduced;
