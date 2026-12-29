// @vitest-environment jsdom
import { MailClientError, type MailClient } from '@relay/client';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { demoClient, gate, openThreadBySubject, press, settle } from './features-support';
import {
  deliverQueuedSends,
  openComposer,
  startQueuedSends,
  UNDO_WINDOW_MS,
} from './support/composer';
import { renderApp, resetStores } from './support/render-app';

const REFUSAL = 'Sending failed: SMTP send failed: connect ECONNREFUSED 127.0.0.1:3025';
const FAILURE = `Mail sa neodoslal, server na odosielanie je nedostupný. Správa ostala v Konceptoch.${REFUSAL}`;

const refused = () =>
  Promise.reject(new MailClientError({ code: 'provider_error', message: REFUSAL }));

const start = async (client: MailClient, undoSendMs?: number) => {
  renderApp({ demo: () => client, undoSendMs });
  await screen.findByRole('listbox', { name: 'Konverzácie' });
};

const toasts = () => screen.queryAllByRole('status').map((item) => item.textContent);

const undoButton = () => screen.queryByRole('button', { name: /^Späť Z/ });

const writeTo = (email: string) => {
  const dialog = openComposer();
  act(() => {
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Komu' }), {
      target: { value: `${email}, ` },
    });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Predmet' }), {
      target: { value: `Pre ${email}` },
    });
  });
  const body = within(dialog).getByRole('textbox', { name: 'Text správy' });
  act(() => {
    fireEvent.change(body, { target: { value: `Správa pre ${email}` } });
  });
  press('Enter', { ctrlKey: true }, body);
};

const sendReplyTo = async (subject: string) => {
  await openThreadBySubject(subject);
  press('r', {}, document.body);
  const area = await screen.findByRole('textbox', { name: 'Odpoveď' });
  act(() => {
    fireEvent.change(area, { target: { value: 'Idem.' } });
  });
  press('Enter', { ctrlKey: true }, area);
};

describe('send feedback', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('reports a new message as sent only after the server took it', async () => {
    const base = demoClient();
    const held = gate();
    const started = gate();
    await start({
      ...base,
      send: async (body) => {
        started.open();
        await held.wait();
        return base.send(body);
      },
    });
    writeTo('eva@firma.sk');
    expect(toasts()).toEqual(['Odosiela sa eva@firma.sk·Späť Z']);
    expect(undoButton()).not.toBeNull();

    await act(() => started.wait());
    expect(undoButton()).toBeNull();
    expect(toasts()).toEqual(['Odosiela sa eva@firma.sk']);

    held.open();
    await waitFor(() => {
      expect(toasts()).toEqual(['Odoslané eva@firma.sk']);
    });
  });

  it('does not offer undo with Z once sending started', async () => {
    const base = demoClient();
    const held = gate();
    const started = gate();
    await start({
      ...base,
      send: async (body) => {
        started.open();
        await held.wait();
        return base.send(body);
      },
    });
    writeTo('eva@firma.sk');
    await act(() => started.wait());
    press('z', {}, document.body);
    expect(toasts()).toEqual(['Už sa nedá vrátiť']);
    expect(screen.queryByRole('dialog', { name: 'Nová správa' })).toBeNull();
    held.open();
    await settle();
  });

  it.each(['button', 'key'])(
    'returns the message with the undo %s and sends nothing',
    async (by) => {
      const base = demoClient();
      let sends = 0;
      const client: MailClient = {
        ...base,
        send: (body) => {
          sends += 1;
          return base.send(body);
        },
      };
      await start(client, UNDO_WINDOW_MS);
      writeTo('eva@firma.sk');
      const button = undoButton() ?? document.body;
      if (by === 'button') {
        act(() => {
          fireEvent.click(button);
        });
      }
      if (by === 'key') {
        press('z', {}, document.body);
      }
      expect(screen.getByRole('textbox', { name: 'Text správy' })).toHaveProperty(
        'value',
        'Správa pre eva@firma.sk',
      );
      await deliverQueuedSends();
      expect(sends).toBe(0);
    },
  );

  it('keeps a failure on screen while the user goes on working', async () => {
    const base = demoClient();
    await start({ ...base, send: refused });
    writeTo('eva@firma.sk');
    await waitFor(() => {
      expect(toasts()).toEqual([FAILURE]);
    });
    expect(screen.getByText(REFUSAL).tagName).toBe('SMALL');
    expect((await base.listDrafts()).map((draft) => draft.body)).toContain(
      'Správa pre eva@firma.sk',
    );
    press('e', {}, document.body);
    expect(toasts()).toEqual([FAILURE, 'Hotovo·Späť Z']);
  });

  it('keeps the failure of one send and the undo of another apart', async () => {
    const base = demoClient();
    const first = gate();
    const second = gate();
    await start(
      {
        ...base,
        send: async (body) => {
          const toFirst = body.source === 'inline' && body.draft.to[0]?.email === 'prva@firma.sk';
          await (toFirst ? first : second).wait();
          return toFirst ? refused() : base.send(body);
        },
      },
      UNDO_WINDOW_MS,
    );
    writeTo('prva@firma.sk');
    startQueuedSends();
    writeTo('druha@firma.sk');
    first.open();
    await waitFor(() => {
      expect(toasts()[0]).toBe(FAILURE);
    });
    expect(toasts()[1]).toContain('Odosiela sa druha@firma.sk');
    expect(undoButton()).not.toBeNull();
    second.open();
    await deliverQueuedSends();
    await waitFor(() => {
      expect(toasts()).toEqual([FAILURE, 'Odoslané druha@firma.sk']);
    });
  });

  it('does not let an older success hide the undo of a newer send', async () => {
    const base = demoClient();
    const firstStarted = gate();
    const first = gate();
    const second = gate();
    const delivered: string[] = [];
    await start(
      {
        ...base,
        send: async (body) => {
          const to = body.source === 'inline' ? (body.draft.to[0]?.email ?? '') : '';
          const isFirst = to === 'prva@firma.sk';
          if (isFirst) {
            firstStarted.open();
          }
          await (isFirst ? first : second).wait();
          const response = await base.send(body);
          delivered.push(to);
          return response;
        },
      },
      UNDO_WINDOW_MS,
    );
    writeTo('prva@firma.sk');
    startQueuedSends();
    await act(() => firstStarted.wait());
    writeTo('druha@firma.sk');
    first.open();
    await waitFor(() => {
      expect(delivered).toEqual(['prva@firma.sk']);
    });
    await settle();
    expect(toasts()).toHaveLength(1);
    expect(toasts()[0]).toContain('Odosiela sa druha@firma.sk');
    expect(undoButton()).not.toBeNull();
    second.open();
    await deliverQueuedSends();
    await waitFor(() => {
      expect(toasts()).toEqual(['Odoslané druha@firma.sk']);
    });
  });

  it('reports a reply as sent even when archiving the thread fails', async () => {
    const base = demoClient();
    let archives = 0;
    await start({
      ...base,
      applyThreadAction: () => {
        archives += 1;
        return Promise.reject(new Error('archivácia zlyhala'));
      },
    });
    await sendReplyTo('Obed v piatok?');
    expect(toasts()[0]).toContain('Odosiela sa z meno@efabrica.sk');
    await waitFor(() => {
      expect(toasts()).toEqual(['Odoslané z meno@efabrica.sk']);
    });
    await settle();
    expect(archives).toBeGreaterThan(0);
    expect(toasts()).toEqual(['Odoslané z meno@efabrica.sk']);
  });

  it('reports a failed reply, keeps its draft and does not archive the thread', async () => {
    const base = demoClient();
    const actions: string[] = [];
    await start({
      ...base,
      send: refused,
      applyThreadAction: (id, action) => {
        actions.push(action.type);
        return base.applyThreadAction(id, action);
      },
    });
    await sendReplyTo('Obed v piatok?');
    await waitFor(() => {
      expect(toasts()).toEqual([FAILURE]);
    });
    expect(actions).not.toContain('archive');
    expect((await base.listDrafts()).map((draft) => draft.body)).toContain('Idem.');
  });
});
