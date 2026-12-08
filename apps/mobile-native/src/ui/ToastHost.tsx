import type { ToastList, ToastStore } from '@relay/client/mobile';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ToastCard } from './ToastCard';
import { useToastInset } from './toast-inset';
import { useAnnounceToasts } from './use-announce-toasts';

export interface ToastHostProps {
  readonly store: ToastStore;
}

const GAP = 8;

const allToasts = (list: ToastList): ToastList => list;

export function ToastHost({ store }: ToastHostProps) {
  const toasts = store.useToasts(allToasts);
  const { bottom } = useSafeAreaInsets();
  const tabBar = useToastInset((state) => state.tabBar);
  useAnnounceToasts(toasts);
  return (
    <View
      testID="toast-host"
      style={[styles.host, { bottom: (tabBar > 0 ? tabBar : bottom) + GAP }]}
    >
      {toasts.map((toast) => (
        <ToastCard key={toast.id} toast={toast} onAction={store.runAction} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 16,
    right: 16,
    gap: GAP,
    pointerEvents: 'box-none',
  },
});
