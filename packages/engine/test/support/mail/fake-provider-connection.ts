import type { AccountCredentials } from '@relay/shared/domain';
import type { RemoteMessageRecord, FakeMailbox, FakeMailServer } from './fake-mail-server';
import { connectionFailure, takeConnectGate } from './fake-connection';
import type { ChangeListener } from './fake-idle';
import { openFakeStream, type OpenedMailbox, streamFakeMailbox } from './fake-open-mailbox';
import { recordsOf } from './fake-message-streams';
import { missing } from './fake-records';

export abstract class FakeProviderConnection {
  protected connected = false;
  protected readonly listeners = new Set<ChangeListener>();
  private readonly inFlight = new Set<(error: Error) => void>();
  private aborted = false;

  constructor(
    protected readonly server: FakeMailServer | null,
    protected readonly credentials: AccountCredentials,
  ) {}

  connect(): Promise<void> {
    if (this.server === null) {
      return Promise.reject(new Error('Unknown host'));
    }
    if (this.aborted) {
      return Promise.reject(new Error('Connection was interrupted'));
    }
    if (this.connected) {
      return Promise.resolve();
    }
    const gate = takeConnectGate(this.server);
    if (gate !== null) {
      return this.abortable(gate.then(() => this.connect()));
    }
    const failure = connectionFailure(this.server, this.credentials);
    if (failure !== null) {
      return Promise.reject(failure);
    }
    this.connected = true;
    this.server.openConnections += 1;
    return Promise.resolve();
  }

  close(): Promise<void> {
    this.listeners.forEach((listener) => this.server?.listeners.delete(listener));
    this.listeners.clear();
    if (this.connected && this.server !== null) {
      this.server.openConnections -= 1;
    }
    this.connected = false;
    return Promise.resolve();
  }

  abort(): void {
    this.aborted = true;
    void this.close();
    const pending = [...this.inFlight];
    this.inFlight.clear();
    pending.forEach((reject) => {
      reject(new Error('Connection was interrupted'));
    });
  }

  protected readRecords<Item>(
    path: string,
    uidValidity: number,
    uids: readonly number[],
    read: (record: RemoteMessageRecord) => Item,
  ): Promise<Item[]> {
    const opened = this.openStream(path, uidValidity);
    if (opened instanceof Error) {
      return Promise.reject(opened);
    }
    return Promise.resolve(recordsOf(opened.mailbox, uids).map(read));
  }

  protected openStream(path: string, uidValidity: number | null): OpenedMailbox | Error {
    return openFakeStream(this.server, this.connected, path, uidValidity);
  }

  protected streamMailbox(path: string, failure: string): OpenedMailbox | Error {
    return streamFakeMailbox(this.connected ? this.server : null, path, failure);
  }

  protected withMailbox<Result>(
    path: string,
    operation: (mailbox: FakeMailbox, server: FakeMailServer) => Promise<Result>,
  ): Promise<Result> {
    return this.guard((server) => {
      const mailbox = server.find(path);
      return mailbox === null ? missing(`Mailbox ${path}`) : operation(mailbox, server);
    });
  }

  protected guard<Result>(operation: (server: FakeMailServer) => Promise<Result>): Promise<Result> {
    if (!this.connected || this.server === null) {
      return Promise.reject(new Error('Not connected'));
    }
    if (this.server.failOperations !== null) {
      return Promise.reject(new Error(this.server.failOperations));
    }
    return this.abortable(operation(this.server));
  }

  private abortable<Result>(work: Promise<Result>): Promise<Result> {
    return new Promise<Result>((resolve, reject) => {
      this.inFlight.add(reject);
      work.then(resolve, reject).finally(() => this.inFlight.delete(reject));
    });
  }
}
