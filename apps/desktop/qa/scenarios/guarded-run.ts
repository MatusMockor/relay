import assert from 'node:assert/strict';
import { type ConsoleWatch, watchConsole } from '../app/console-watch';
import { closeLayers } from '../app/layers';
import { continuedBooks } from '../capture/continued-books';
import { GuardClient } from '../guard/guard-client';
import { appLogs, type Forbidden, leaksIn, loggedProblems } from '../sources/leak-checks';
import { type AppSession, scenarioLog, type SessionOptions, withAppSession } from './app-session';
import type { ScenarioName } from './registry';
import { type StepRecorder, stepRecorder } from './scenario-steps';

export interface GuardedSession extends AppSession {
  readonly guard: GuardClient;
  readonly check: StepRecorder;
}

export interface GuardedRunOptions extends SessionOptions {
  readonly profileDir: string;
}

const STEP_TIMEOUT_MS = 10_000;

export class GuardedRun {
  readonly failures: string[] = [];
  private readonly watches: ConsoleWatch[] = [];
  private readonly blocked: string[] = [];
  private readonly options: GuardedRunOptions;

  constructor(
    private readonly name: ScenarioName,
    options: GuardedRunOptions,
  ) {
    this.options = { openBook: continuedBooks(name), ...options };
  }

  start(run: (session: GuardedSession) => Promise<void>): Promise<void> {
    return withAppSession(this.name, this.options, async (app) => {
      const guard = new GuardClient(app.app.electron);
      const check = stepRecorder(app, () => closeLayers(app.page));
      app.page.setDefaultTimeout(STEP_TIMEOUT_MS);
      this.watches.push(watchConsole(app.page));
      try {
        await run({ ...app, guard, check });
      } finally {
        this.failures.push(...check.failures);
        this.blocked.push(...(await guard.blocked()));
      }
    });
  }

  assertNothingBlocked(): void {
    assert.deepEqual([...new Set(this.blocked)], [], 'only connected services are contacted');
  }

  async assertClean(forbidden: Forbidden): Promise<void> {
    const logs = await appLogs(this.options.profileDir);
    const consoleLog = {
      name: 'window console',
      text: this.watches.flatMap(({ everything }) => everything).join('\n'),
    };
    const report = {
      failures: this.failures,
      leaks: leaksIn([...logs, consoleLog], forbidden),
      consoleProblems: this.watches.flatMap(({ problems }) => problems),
      logProblems: loggedProblems(logs),
      blockedHosts: [...new Set(this.blocked)],
    };
    scenarioLog(this.name)(`report ${JSON.stringify(report, null, 2)}`);
    assert.deepEqual([...report.failures, ...report.leaks, ...report.consoleProblems], []);
  }
}
