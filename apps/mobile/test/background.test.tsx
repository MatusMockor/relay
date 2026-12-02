import { afterEach, describe, expect, it, vi } from 'vitest';
import { advance, send, toastText, UNDO_MS, values } from './support/composer';
import { tap } from './support/mail-list';
import { renderWrittenMail } from './support/render-app';
import { OPEN } from './support/toasts';

describe('going to the background', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps the text when the flushed mail fails', async () => {
    const { background } = await renderWrittenMail(() => Promise.reject(new Error('Nejde to')));
    send();
    await background();
    await advance(0);
    expect(toastText()).toBe('Odoslanie zlyhalo: Nejde to');
    tap(OPEN);
    expect(values()).toMatchObject({ subject: 'Víkend', body: 'Ahoj, prídeš?' });
  });

  it('listens only while the app is mounted, once also in StrictMode', async () => {
    const { sent, background, unmount, platform } = await renderWrittenMail();
    expect(platform.listenerCount).toBe(1);
    send();
    unmount();
    expect(platform.listenerCount).toBe(0);
    await background();
    expect(sent).toEqual([]);
    await advance(UNDO_MS);
    expect(sent).toHaveLength(1);
  });
});
