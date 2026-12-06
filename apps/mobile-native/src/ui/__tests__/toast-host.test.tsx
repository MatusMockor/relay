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
    const button = screen.getByRole('button', { name: 'Hotovo, Obed v piatok?, Späť' });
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

    expect(announce.mock.calls).toEqual([['Hotovo, Obed v piatok?, Späť'], ['Mail odoslaný']]);
  });

  it('names each send undo by its subject when spoken and on the button', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    announce.mockClear();
    const store = await renderHost();

    await act(() => {
      store.show('Odosielam mail...', { key: 'a', action: undoAction('Odoslanie mailu, Obed') });
    });
    await act(() => {
      store.show('Odosielam mail...', { key: 'b', action: undoAction('Odoslanie mailu, Faktúra') });
    });

    expect(announce.mock.calls).toEqual([
      ['Odoslanie mailu, Obed, Späť'],
      ['Odoslanie mailu, Faktúra, Späť'],
    ]);
    expect(screen.getByRole('button', { name: 'Odoslanie mailu, Obed, Späť' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Odoslanie mailu, Faktúra, Späť' })).toBeTruthy();
  });

  it('keeps at most three cards with a button', async () => {
    const store = await renderHost();

    await act(() => {
      ['Prvý', 'Druhý', 'Tretí', 'Štvrtý'].forEach((message) => {
        store.show(message, { key: message, action: undoAction(message) });
      });
    });

    expect(screen.getAllByRole('button', { name: /, Späť$/ })).toHaveLength(3);
    expect(screen.queryByText('Prvý')).toBeNull();
    expect(screen.getByText('Štvrtý')).toBeTruthy();
  });
});
