import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { LaunchService } from '../src';
import { fakeProject, type FakeT3Server, requestWith } from './support';
import { LAUNCH, LaunchBench } from './support/launch-bench';

const API = '/work/shop/api';
const WEB = '/work/shop/web';
const trackedFolders = [
  { path: API, name: 'api', discovered: true },
  { path: WEB, name: 'web' },
];

let bench: LaunchBench;
let t3: FakeT3Server;
let service: LaunchService;

beforeEach(async () => {
  bench = await LaunchBench.start();
  t3 = bench.t3;
  t3.state.local.projects = [
    fakeProject({ workspaceRoot: '/work/shop', repositoryIdentity: null, trackedFolders }),
  ];
  service = bench.service();
});

afterEach(() => bench.stop());

describe('a launch in a folder of a project', () => {
  it('makes a worktree only of the chosen repository and names it', async () => {
    const outcome = await service.launch(requestWith({ action: 'fix', folderPath: API }));

    expect(outcome).toMatchObject({ status: 'started' });
    expect(t3.threads[0]?.workspaceStrategy).toEqual({
      type: 'worktree',
      repositories: [{ path: API }],
    });
    expect(t3.threads[0]?.message).toContain(
      'Priečinok v projekte: api. Pracuj iba v jeho worktree.',
    );
  });

  it.each(['check', 'propose'] as const)('stays in the project for %s', async (action) => {
    await service.launch(requestWith({ action, folderPath: WEB }));

    expect(t3.threads[0]?.workspaceStrategy).toEqual({ type: 'root' });
    expect(t3.threads[0]?.message).toContain(`web (${WEB}). Pracuj iba v ňom.`);
  });

  it('refuses a folder the project no longer tracks', async () => {
    const outcome = await service.launch(requestWith({ folderPath: '/work/shop/gone' }));

    expect(outcome).toMatchObject({ reason: 'folder-missing' });
    expect(t3.callsTo(LAUNCH)).toHaveLength(0);
  });

  it('asks for a folder only when a fix has several repositories to choose from', async () => {
    const wholeProject = requestWith({ action: 'fix' });
    expect(await service.launch(wholeProject)).toMatchObject({ reason: 'folder-required' });
    expect(t3.callsTo(LAUNCH)).toHaveLength(0);

    t3.state.local.projects = [fakeProject({ trackedFolders })];
    expect(await service.launch(wholeProject)).toMatchObject({ status: 'started' });
    expect(t3.threads[0]?.workspaceStrategy).toEqual({ type: 'worktree' });
  });
});
