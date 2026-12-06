import { createToastStore, type ToastAction, type ToastStore } from '@relay/client/mobile';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { z } from 'zod';
import { ToastHost } from '../ToastHost';

const TouchTargetSchema = z.object({ minHeight: z.number(), minWidth: z.number() });

const stores: ToastStore[] = [];

const renderHost = async (): Promise<ToastStore> => {
  const store = createToastStore();
  stores.push(store);
  await render(
    <SafeAreaProvider>
      <ToastHost store={store} />
    </SafeAreaProvider>,
  );
  return store;
};

const undoAction = (about: string, runs: string[] = []): ToastAction => ({
  label: 'Späť',
  about,
  run: () => {
    runs.push(about);
  },
});

afterEach(() => {
  stores.splice(0).forEach((store) => {
    store.reset();
  });
});

describe('ToastHost', () => {
  it('shows a card with Späť and runs it once', async () => {
    const store = await renderHost();
    const runs: string[] = [];
    let id = 0;

    await act(() => {
      id = store.show('Hotovo', { action: undoAction('Hotovo, Obed v piatok?', runs) });
    });

    expect(screen.getByText('Hotovo')).toBeTruthy();
    const button = screen.getByRole('button', { name: 'Späť' });
    expect(button.props.accessibilityHint).toBe('Hotovo, Obed v piatok?');
    const { minHeight, minWidth } = TouchTargetSchema.parse(StyleSheet.flatten(button.props.style));
    expect(minHeight).toBeGreaterThanOrEqual(44);
    expect(minWidth).toBeGreaterThanOrEqual(44);

    await fireEvent.press(button);
    await act(() => {
      store.runAction(id);
    });

    expect(runs).toEqual(['Hotovo, Obed v piatok?']);
    expect(screen.queryByText('Hotovo')).toBeNull();
  });

  it('announces a new card to VoiceOver', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    announce.mockClear();
    const store = await renderHost();

    await act(() => {
      store.show('Hotovo', { key: 'a', action: undoAction('Hotovo, Obed v piatok?') });
    });
    await act(() => {
      store.show('Mail odoslaný');
    });

    expect(announce.mock.calls).toEqual([['Hotovo, Späť'], ['Mail odoslaný']]);
  });

  it('keeps at most three cards with a button', async () => {
    const store = await renderHost();

    await act(() => {
      ['Prvý', 'Druhý', 'Tretí', 'Štvrtý'].forEach((message) => {
        store.show(message, { key: message, action: undoAction(message) });
      });
    });

    expect(screen.getAllByRole('button', { name: 'Späť' })).toHaveLength(3);
    expect(screen.queryByText('Prvý')).toBeNull();
    expect(screen.getByText('Štvrtý')).toBeTruthy();
  });
});
