import type { AiEvent, AiRunRequest } from '@relay/shared';
import { describe, expect, it, vi } from 'vitest';
import { supportsChatQuotes } from '../src/data/remote/chat-quote-compatibility';
import { useRemoteClient } from './support/remote-client';

const REQUEST: AiRunRequest = {
  input: {
    kind: 'chatAnswer',
    question: 'Prečo v piatok?',
    threadId: null,
    history: [
      { role: 'user', text: 'Čo je nové?' },
      { role: 'assistant', text: 'Faktúra je splatná v piatok.' },
    ],
    quote: [{ text: 'splatná v piatok', before: 'Faktúra je ', after: '.' }],
  },
};

const jobOf = (body: unknown) => ({
  id: 'job-1',
  userId: 'user-1',
  kind: 'chatAnswer',
  status: 'done',
  runnerLocation: 'server',
  runner: 'claude',
  input: (body as AiRunRequest).input,
  output: { kind: 'chatAnswer', text: 'Lebo tak znie zmluva.', references: [] },
  error: null,
  createdAt: '2026-12-29T08:00:00.000Z',
  updatedAt: '2026-12-29T08:00:00.000Z',
});

describe('quotes and the server version', () => {
  const remote = useRemoteClient();

  const sentInput = async (version: string, request = REQUEST) => {
    const server = remote.server();
    server.handle('health.get', () => ({ body: { name: 'relay', version, apiVersion: 1 } }));
    server.handle('ai.createJob', ({ body }) => ({ body: jobOf(body) }));
    const events: AiEvent[] = [];
    remote.connect().runAi(request, (event) => events.push(event));
    await vi.waitFor(() => {
      expect(events.at(-1)?.type).toBe('completed');
    });
    const created = server.requests.filter((item) => item.key === 'ai.createJob');
    expect(created).toHaveLength(1);
    return (created[0]?.body as AiRunRequest).input;
  };

  it('sends the quote field to a server that knows it', async () => {
    expect(await sentInput('0.1.40')).toEqual(REQUEST.input);
  });

  it('moves the quote into the wrapped history for an older server', async () => {
    const input = await sentInput('0.1.39');

    expect(input).not.toHaveProperty('quote');
    expect(input).toMatchObject({
      question: expect.stringMatching(/Moja otázka: Prečo v piatok\?$/) as string,
      history: [
        { role: 'user', text: 'Čo je nové?' },
        { role: 'assistant', text: 'Faktúra je splatná v piatok.' },
        { role: 'user' },
        { role: 'assistant', text: 'splatná v piatok' },
      ],
    });
  });

  const quotedHistory: AiRunRequest = {
    input: {
      kind: 'chatAnswer',
      question: 'A ďalej?',
      threadId: null,
      history: [
        {
          role: 'user',
          text: 'Prečo v piatok?',
          quote: [{ text: 'splatná v piatok', before: 'Faktúra je ', after: '.' }],
        },
        { role: 'assistant', text: 'Lebo tak znie zmluva.' },
      ],
    },
  };

  it('sends the quotes of earlier questions to a server that knows them', async () => {
    expect(await sentInput('0.1.40', quotedHistory)).toEqual(quotedHistory.input);
  });

  it('moves the quotes of earlier questions into the wrapped history for an older server', async () => {
    const input = await sentInput('0.1.39', quotedHistory);

    expect(input).toMatchObject({
      question: 'A ďalej?',
      history: [
        { role: 'user' },
        { role: 'assistant', text: 'splatná v piatok' },
        {
          role: 'user',
          text: expect.stringMatching(/Moja otázka: Prečo v piatok\?$/) as string,
        },
        { role: 'assistant', text: 'Lebo tak znie zmluva.' },
      ],
    });
    expect(JSON.stringify(input)).not.toContain('"quote"');
  });

  it('does not ask for the version when nothing is quoted', async () => {
    await sentInput('0.1.39', {
      input: { kind: 'chatAnswer', question: 'Čo je nové?', threadId: null, history: [] },
    });

    expect(remote.server().requests.some((item) => item.key === 'health.get')).toBe(false);
  });

  it('compares versions by number', () => {
    expect(['0.1.40', '0.2.0', '1.0.0', 'v0.1.100'].map(supportsChatQuotes)).toEqual([
      true,
      true,
      true,
      true,
    ]);
    expect(['0.1.39', '0.1.9', '0.0.99', 'test'].map(supportsChatQuotes)).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });
});
