import {
  HttpsFileFetcher,
  ImageAttacher,
  LaunchService,
  type SourceFileFetcher,
  type T3Session,
  T3McpClient,
  T3SessionService,
} from '../../src';
import { type FakeAccess, FakeT3Server } from './fake-t3';
import { FixedClock } from './fixed-clock';
import { MemoryLaunchRecordRepository } from './memory-launch-record-repository';
import { MemoryT3SessionStore } from './memory-t3-session-store';

export const LAUNCH = 't3_thread_launch';

export class LaunchBench {
  readonly clock = new FixedClock('2026-12-29T10:00:00.000Z');
  readonly store = new MemoryT3SessionStore();
  readonly records = new MemoryLaunchRecordRepository();
  readonly waited: number[] = [];

  private constructor(readonly t3: FakeT3Server) {}

  static async start(): Promise<LaunchBench> {
    const bench = new LaunchBench(await FakeT3Server.start());
    await bench.signIn('auto-accept-edits');
    return bench;
  }

  stop(): Promise<void> {
    return this.t3.stop();
  }

  signIn(access: FakeAccess): Promise<void> {
    const session: T3Session = {
      accessToken: this.t3.issueToken(access),
      expiresAt: '2027-01-28T10:00:00.000Z',
      environmentId: 'env-local',
      resource: this.t3.mcpUrl,
      grantedMode: access,
    };
    return this.store.save(session);
  }

  service(files: SourceFileFetcher = new HttpsFileFetcher({ allowedHosts: {} })): LaunchService {
    const { clock, records, store, t3 } = this;
    const sessions = new T3SessionService({ mcpUrl: t3.mcpUrl, store, clock });
    const client = new T3McpClient({ mcpUrl: t3.mcpUrl, tokens: sessions, launchTimeoutMs: 1000 });
    return new LaunchService({
      client,
      sessions,
      records,
      clock,
      images: new ImageAttacher(client, files),
      delay: (milliseconds) => {
        this.waited.push(milliseconds);
        return Promise.resolve();
      },
    });
  }
}
