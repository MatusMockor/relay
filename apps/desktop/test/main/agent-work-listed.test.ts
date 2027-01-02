import { type AgentRunState, NO_RUN_FACTS } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SECOND_LOOK_MS } from '../../src/main/agent-work/listed-runs';
import { AgentWorkModuleWorld } from './support/agent-work-module';
import { HERMES_REF, type StubConnection, workDetail } from './support/stub-agent-work';

describe('an open run and the list of runs', () => {
  let world: AgentWorkModuleWorld;

  const list = (state: AgentRunState) => {
    world.overview = [
      {
        source: 'hermes',
        status: 'ok',
        detail: null,
        limited: false,
        checkedAt: '2026-12-29T10:00:00.000Z',
        runs: [
          {
            ...NO_RUN_FACTS,
            source: 'hermes',
            id: 'default/session-1',
            title: 'Porovnanie ponúk',
            state,
            project: null,
            machine: null,
            url: null,
            updatedAt: '2026-12-29T10:00:00.000Z',
            detail: null,
            work: HERMES_REF,
          },
        ],
      },
    ];
  };

  const opened = async (): Promise<StubConnection> => {
    world.view();
    await expect.poll(() => world.hermes.connections.length).toBe(1);
    return world.hermes.connections[0] as StubConnection;
  };

  const emit = (connection: StubConnection, state: AgentRunState) => {
    connection.emit({ type: 'detail', detail: { ...workDetail(HERMES_REF), state } });
  };

  beforeEach(async () => {
    world = await AgentWorkModuleWorld.start();
    list('working');
  });

  afterEach(async () => {
    await world.close();
  });

  it('leaves the list alone while both say the same', async () => {
    const connection = await opened();
    emit(connection, 'working');
    emit(connection, 'working');
    await world.time.advance(SECOND_LOOK_MS);

    expect(world.refreshed).toEqual([]);
  });

  it('reads the source at once when the open run changes', async () => {
    const connection = await opened();
    emit(connection, 'working');
    world.onRefresh = () => {
      list('needsMe');
    };
    emit(connection, 'needsMe');
    await world.time.advance(SECOND_LOOK_MS);

    expect(world.refreshed).toEqual(['hermes']);
  });

  it('reads the source when the run just opened says something else than the list', async () => {
    emit(await opened(), 'done');
    await world.time.advance(0);

    expect(world.refreshed).toEqual(['hermes']);
  });

  it('looks once more when the service lists the change later, then stops', async () => {
    emit(await opened(), 'done');
    await world.time.advance(10 * SECOND_LOOK_MS);

    expect(world.refreshed).toEqual(['hermes', 'hermes']);
  });

  it('does not look again after the run was left', async () => {
    const connection = await opened();
    emit(connection, 'done');
    await world.time.advance(0);
    world.work.close();
    await world.time.advance(10 * SECOND_LOOK_MS);

    expect(world.refreshed).toEqual(['hermes']);
  });
});
