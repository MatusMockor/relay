import { afterEach, describe, expect, it } from 'vitest';
import { HermesSession, type AgentSource } from '../src';
import { PaperclipAgentSource } from '../src/paperclip/paperclip-agent-source';
import { hermesCredentials, hermesSource } from './support/hermes-source';
import { HermesStub } from './support/hermes-stub';
import { card, run } from './support/paperclip-work';
import { issueId, PaperclipStub } from './support/paperclip-stub';
import { NOW, readSource } from './support/reading';
import { startT3Stub, t3SourceOf, thread } from './support/t3-source';

const COMMAND = 'RUN[rm -rf /tmp/skuska]';

const namesOf = async (source: AgentSource) =>
  (await readSource(source)).runs.map(({ title, name, project }) => ({ title, name, project }));

describe('the name of a run that may leave the list', () => {
  let close: () => Promise<void> = () => Promise.resolve();

  afterEach(() => close());

  it('is never the title of a Hermes conversation, which may be a message', async () => {
    const stub = await new HermesStub().start();
    close = () => stub.stop();
    stub.profiles.set('work', { displayName: 'Práca' });
    stub.gateway.add({
      id: 'live',
      profile: 'work',
      title: COMMAND,
      isLive: true,
      rows: [{ role: 'user', text: COMMAND }],
    });
    const session = new HermesSession(hermesCredentials({ baseUrl: stub.url }));

    expect(await namesOf(hermesSource({ baseUrl: stub.url, session }))).toEqual([
      { title: COMMAND, name: null, project: 'Práca' },
    ]);
  });

  it('is never the title of a T3 Code thread, whose origin is not told', async () => {
    const stub = await startT3Stub();
    close = () => stub.stop();
    stub.environments.set('env-own', {
      label: 'own',
      status: 'reachable',
      threads: [thread(COMMAND, 'running')],
    });

    expect(await namesOf(t3SourceOf(stub))).toEqual([
      { title: COMMAND, name: null, project: 'Acme' },
    ]);
  });

  it('is the title of a Paperclip task', async () => {
    const stub = await new PaperclipStub().start();
    close = () => stub.stop();
    stub.live = [run(1, 'running')];
    stub.cards = [card('a', { relatedIssue: { id: issueId(2), title: 'Cenník' } })];
    const source = new PaperclipAgentSource({
      config: { connection: { kind: 'direct', baseUrl: stub.url }, webUrl: null },
      now: () => NOW,
    });

    expect((await namesOf(source)).map(({ name }) => name).sort()).toEqual(['Cenník', 'Úloha 1']);
  });
});
