// @vitest-environment jsdom
import type { MailClient } from '@relay/client';
import type { AiRunRequest, ThreadId } from '@relay/shared';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setUi, useUiStore } from '../src/state/ui-store';
import { demoClient, gate, heldAi, openThreadBySubject, press, settle } from './features-support';
import { deliverQueuedSends } from './support/composer';
import { renderApp, resetStores } from './support/render-app';

describe('reply composer', () => {
  beforeEach(() => {
    resetStores();
  });
  afterEach(() => {
    resetStores();
  });

  it('archives the thread after sending a reply without marking it done', async () => {
    const client = demoClient();
    const subject = 'Obed v piatok?';
    renderApp({ demo: () => client });
    await openThreadBySubject(subject);
    press('r', {}, document.body);
    const area = await screen.findByRole('textbox', { name: 'Odpoveď' });
    fireEvent.change(area, { target: { value: 'V piatok môžem.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Odoslať' }));
    expect(screen.queryByRole('textbox', { name: 'Odpoveď' })).toBeNull();

    await waitFor(async () => {
      const archive = await client.listThreads({ view: 'archive' });
      expect(archive.items.map((item) => item.subject)).toContain(subject);
    });
    const done = await client.listThreads({ view: 'done' });
    expect(done.items.map((item) => item.subject)).not.toContain(subject);
  });

  it('sends an empty reply right away', async () => {
    const client = demoClient();
    const subject = 'Obed v piatok?';
    renderApp({ demo: () => client });
    await openThreadBySubject(subject);
    press('r', {}, document.body);
    const area = await screen.findByRole('textbox', { name: 'Odpoveď' });
    fireEvent.change(area, { target: { value: '' } });
    press('Enter', { ctrlKey: true }, area);
    expect(screen.queryByRole('textbox', { name: 'Odpoveď' })).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('Odosiela sa');

    await waitFor(async () => {
      const archive = await client.listThreads({ view: 'archive' });
      expect(archive.items.map((item) => item.subject)).toContain(subject);
    });
  });

  it('keeps a reply open while Cmd+Enter is only held from before', async () => {
    renderApp({ demo: () => demoClient() });
    await openThreadBySubject('Obed v piatok?');
    press('r', {}, document.body);
    const area = await screen.findByRole('textbox', { name: 'Odpoveď' });
    press('Enter', { ctrlKey: true, repeat: true }, area);
    expect(screen.getByRole('textbox', { name: 'Odpoveď' })).toBe(area);
  });

  it('delivers a reply once when it is sent twice in a row', async () => {
    const base = demoClient();
    let deliveries = 0;
    const client: MailClient = {
      ...base,
      send: (body) => {
        deliveries += 1;
        return base.send(body);
      },
    };
    renderApp({ demo: () => client });
    await openThreadBySubject('Obed v piatok?');
    press('r', {}, document.body);
    const area = await screen.findByRole('textbox', { name: 'Odpoveď' });
    act(() => {
      fireEvent.keyDown(area, { key: 'Enter', ctrlKey: true });
      fireEvent.keyDown(area, { key: 'Enter', ctrlKey: true });
    });
    await deliverQueuedSends();
    expect(deliveries).toBe(1);
  });

  it('does not send a reply to a thread without anyone to answer', async () => {
    const base = demoClient();
    const own = (await base.listAccounts()).map((account) => ({
      name: account.displayName,
      email: account.email,
    }));
    const me = own[0] ?? { name: null, email: '' };
    let deliveries = 0;
    const client: MailClient = {
      ...base,
      getThread: async (id) => {
        const detail = await base.getThread(id);
        return {
          ...detail,
          thread: { ...detail.thread, participants: own },
          messages: detail.messages.map((message) => ({ ...message, from: me, replyTo: [] })),
        };
      },
      send: (body) => {
        deliveries += 1;
        return base.send(body);
      },
    };
    renderApp({ demo: () => client });
    await openThreadBySubject('Podklady k DPH za október');
    press('r', {}, document.body);
    const area = await screen.findByRole('textbox', { name: 'Odpoveď' });
    press('Enter', { ctrlKey: true }, area);
    expect(screen.getByRole('status').textContent).toContain('Doplň, komu správu posielaš');
    expect(screen.getByRole('textbox', { name: 'Odpoveď' })).toBe(area);
    await deliverQueuedSends();
    expect(deliveries).toBe(0);
  });

  it('restores the reply when saving its draft fails', async () => {
    const base = demoClient();
    const client: MailClient = {
      ...base,
      updateDraft: () => Promise.reject(new Error('server neodpovedá')),
      createDraft: () => Promise.reject(new Error('server neodpovedá')),
    };
    renderApp({ demo: () => client });
    await openThreadBySubject('Obed v piatok?');
    press('r', {}, document.body);
    const area = await screen.findByRole('textbox', { name: 'Odpoveď' });
    fireEvent.change(area, { target: { value: 'Ahoj, nový text odpovede.' } });
    press('Escape', {}, area);
    await settle();
    const restored = screen.getByRole('textbox', { name: 'Odpoveď' });
    expect((restored as HTMLTextAreaElement).value).toBe('Ahoj, nový text odpovede.');
  });

  it('does not write an older rewrite into a newer reply on the same thread', async () => {
    const base = demoClient();
    const gates = [gate(), gate()];
    let calls = 0;
    const client: MailClient = {
      ...base,
      runAi: (request, listener) => {
        const held = gates[calls] ?? gate();
        calls += 1;
        let stop: () => void = () => undefined;
        let stopped = false;
        void held.wait().then(() => {
          if (!stopped) {
            stop = base.runAi(request, listener);
          }
        });
        return () => {
          stopped = true;
          stop();
        };
      },
    };
    renderApp({ demo: () => client });
    await openThreadBySubject('Obed v piatok?');
    press('r', {}, document.body);
    press('j', { ctrlKey: true }, await screen.findByRole('textbox', { name: 'Odpoveď' }));
    fireEvent.click(screen.getByRole('button', { name: 'kratšie' }));
    const threadId = useUiStore.getState().reply?.threadId ?? ('' as ThreadId);
    act(() => {
      setUi({ reply: null });
    });
    act(() => {
      setUi({
        reply: {
          threadId,
          accountId: '' as never,
          text: 'Druhá odpoveď',
          draftId: null,
          aiOpen: false,
          busy: false,
        },
      });
    });
    press('j', { ctrlKey: true }, screen.getByRole('textbox', { name: 'Odpoveď' }));
    fireEvent.click(screen.getByRole('button', { name: 'formálnejšie' }));
    expect(calls).toBe(2);
    gates[0]?.open();
    await settle(50);
    expect(useUiStore.getState().reply?.busy).toBe(true);
    gates[1]?.open();
    await waitFor(() => {
      expect(useUiStore.getState().reply?.busy).toBe(false);
    });
  });

  it('refuses to send a reply while AI is still rewriting it', async () => {
    const held = gate();
    renderApp({ demo: () => heldAi(demoClient(), held, []) });
    await openThreadBySubject('Obed v piatok?');
    press('r', {}, document.body);
    const area = await screen.findByRole('textbox', { name: 'Odpoveď' });
    fireEvent.change(area, { target: { value: 'V piatok môžem.' } });
    press('j', { ctrlKey: true }, area);
    fireEvent.click(screen.getByRole('button', { name: 'kratšie' }));
    press('Enter', { ctrlKey: true }, screen.getByRole('textbox', { name: 'Odpoveď' }));
    expect(screen.getByText('Počkaj, kým AI dokončí text')).toBeDefined();
    expect(screen.getByRole('textbox', { name: 'Odpoveď' })).toBeDefined();
    held.open();
    await waitFor(() => {
      expect(useUiStore.getState().reply?.busy).toBe(false);
    });
  });

  it('restores a reply whose save failed without a stale busy flag', async () => {
    const base = demoClient();
    const aiGate = gate();
    const saveGate = gate();
    const client: MailClient = {
      ...heldAi(base, aiGate, []),
      updateDraft: async () => {
        await saveGate.wait();
        return Promise.reject(new Error('server neodpovedá'));
      },
    };
    renderApp({ demo: () => client });
    await openThreadBySubject('Obed v piatok?');
    press('r', {}, document.body);
    const area = await screen.findByRole('textbox', { name: 'Odpoveď' });
    fireEvent.change(area, { target: { value: 'Zmenený text' } });
    press('j', { ctrlKey: true }, area);
    fireEvent.click(screen.getByRole('button', { name: 'kratšie' }));
    press('Escape', {}, screen.getByRole('textbox', { name: 'Odpoveď' }));
    expect(useUiStore.getState().reply).toBeNull();
    aiGate.open();
    await settle(50);
    saveGate.open();
    await waitFor(() => {
      expect(useUiStore.getState().reply?.busy).toBe(false);
    });
    expect(screen.getByRole('textbox', { name: 'Odpoveď' }).hasAttribute('readonly')).toBe(false);
  });

  it('does not write a finished rewrite into a reply for another thread', async () => {
    const base = demoClient();
    const held = gate();
    const requests: AiRunRequest[] = [];
    const client = heldAi(base, held, requests);
    const page = await base.listThreads({ view: 'inbox' });
    const other = page.items.find((item) => item.subject !== 'Obed v piatok?');
    renderApp({ demo: () => client });
    await openThreadBySubject('Obed v piatok?');
    press('r', {}, document.body);
    const area = await screen.findByRole('textbox', { name: 'Odpoveď' });
    press('j', { ctrlKey: true }, area);
    fireEvent.click(screen.getByRole('button', { name: 'kratšie' }));
    expect(requests).toHaveLength(1);
    act(() => {
      setUi({
        reply: {
          threadId: other?.id ?? ('' as ThreadId),
          accountId: other?.accountId ?? ('' as never),
          text: 'Moja rozpísaná odpoveď',
          draftId: null,
          aiOpen: false,
          busy: false,
        },
      });
    });
    held.open();
    await settle(50);
    expect(useUiStore.getState().reply?.text).toBe('Moja rozpísaná odpoveď');
    expect(useUiStore.getState().reply?.busy).toBe(false);
  });
});
