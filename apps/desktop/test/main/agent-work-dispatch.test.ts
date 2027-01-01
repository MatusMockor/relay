import { HermesSession, NodeHttpTransport } from '@relay/agent-overview';
import type { AgentOverviewConfig, AgentWorkWrite } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { AgentWorkAccess } from '../../src/main/agent-work/agent-work-access';
import { AgentWorkSources } from '../../src/main/agent-work/agent-work-sources';
import { WriteDispatch } from '../../src/main/agent-work/write-dispatch';
import { HERMES_SERVER } from './support/agent-work-module';
import { createTestLogger } from './support/memory-log-sink';
import { stubHermesWork, stubPaperclipWork } from './support/stub-agent-work';

const OTHER_SERVER = { ...HERMES_SERVER, baseUrl: 'https://other.example.test' };

const configured = (hermes: AgentOverviewConfig['hermes']): AgentOverviewConfig => ({
  t3: null,
  hermes,
  paperclip: null,
});

describe('sending a write while the source is being changed', () => {
  it('sends nothing when the setup changes between the act and the write', async () => {
    const setups = [configured(HERMES_SERVER), configured(OTHER_SERVER)];
    const opened: string[] = [];
    const sources = new AgentWorkSources({
      config: { get: () => Promise.resolve(setups.shift() ?? configured(OTHER_SERVER)) },
      factories: {
        hermes: ({ config }) => {
          opened.push(config.baseUrl);
          return stubHermesWork();
        },
        paperclip: stubPaperclipWork,
      },
      transport: new NodeHttpTransport(),
      hermesSession: new HermesSession({
        get: () => Promise.resolve(null),
        set: () => Promise.resolve(),
        replace: () => Promise.resolve(false),
        delete: () => Promise.resolve(),
      }),
      now: () => new Date(),
    });
    const dispatch = new WriteDispatch({
      access: new AgentWorkAccess(
        {
          assertVisible: () => Promise.resolve(),
          visiblePeriod: () => new AbortController().signal,
        },
        sources,
      ),
      refreshOverview: () => undefined,
      logger: createTestLogger().logger,
      timeoutMs: 1_000,
    });
    let sent = 0;
    const identity = await dispatch.bind('hermes', null);
    const write = dispatch.send<AgentWorkWrite<null>>({
      kind: 'hermes',
      identity,
      write: () => {
        sent += 1;
        return Promise.resolve({ status: 'done', value: null });
      },
      uncertain: () => ({ status: 'uncertain', message: 'Neisté.' }),
    });

    await expect(write).rejects.toMatchObject({ reason: 'changed' });
    expect(opened).toEqual([OTHER_SERVER.baseUrl]);
    expect(sent).toBe(0);
  });
});
