import type { Logger } from '@relay/engine';
import type { LocalCore, Timers } from '@relay/local-runtime';
import {
  createIpcErrorReporter,
  createLocalMailHandlers,
  createLocalStreamHandlers,
  IpcInvokeRouter,
  IpcStreamRouter,
  toApiError,
} from '@relay/local-runtime/ipc';
import type { ApiErrorBody } from '@relay/shared/api';
import type {
  IpcResult,
  IpcStreamCancelEnvelope,
  IpcStreamMessage,
  IpcStreamStartEnvelope,
} from '@relay/shared/ipc';
import { LOCAL_USER_ID } from '@relay/store-sqlite/expo';
import type { FromCore } from '../protocol/from-core';
import { CORE_CLOSING, CORE_NOT_BOOTED, REPLY_UNDELIVERABLE } from './boot-error';

export const CORE_DRAIN_TIMEOUT_MS = 2_000;

export interface ServedCore {
  readonly invokes: IpcInvokeRouter;
  readonly streams: IpcStreamRouter;
}

export interface CoreRequestsDeps {
  readonly post: (message: FromCore) => boolean;
  readonly logger: Logger;
  readonly timers: Timers;
  readonly drainTimeoutMs?: number;
}

export const serveCore = (core: LocalCore, logger: Logger): ServedCore => ({
  invokes: new IpcInvokeRouter(
    createLocalMailHandlers({
      userId: LOCAL_USER_ID,
      services: core.services,
      sync: core.sync,
      history: core.history,
      hub: core.hub,
    }),
    createIpcErrorReporter(logger),
  ),
  streams: new IpcStreamRouter(createLocalStreamHandlers(core.hub)),
});

const failure = (error: ApiErrorBody): IpcResult<never> => ({ ok: false, error });

export class CoreRequests {
  readonly booted: Promise<void>;
  private readonly served: Promise<ServedCore | null>;
  private readonly inFlight = new Set<Promise<void>>();
  private stopping = false;

  constructor(
    served: Promise<ServedCore | null>,
    private readonly deps: CoreRequestsDeps,
  ) {
    this.served = served;
    this.booted = served.then(() => undefined);
  }

  invoke(id: number, envelope: unknown): void {
    const answering = this.answer(id, envelope, this.stopping).catch((error: unknown) => {
      this.deps.logger.error('A core request could not be answered', { error });
    });
    this.inFlight.add(answering);
    void answering.finally(() => {
      this.inFlight.delete(answering);
    });
  }

  startStream(envelope: IpcStreamStartEnvelope): void {
    void this.open(envelope);
  }

  cancelStream(envelope: IpcStreamCancelEnvelope): void {
    void this.served.then((served) => {
      served?.streams.cancel(envelope);
    });
  }

  async stop(): Promise<void> {
    this.stopping = true;
    const served = await this.served;
    served?.streams.cancelAll();
    await this.drain();
  }

  private drain(): Promise<void> {
    if (this.inFlight.size === 0) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const deadline = this.deps.timers.after(
        this.deps.drainTimeoutMs ?? CORE_DRAIN_TIMEOUT_MS,
        () => {
          this.deps.logger.warn('Core requests were still running at shutdown', {
            running: this.inFlight.size,
          });
          resolve();
        },
      );
      void Promise.allSettled([...this.inFlight]).then(() => {
        deadline.cancel();
        resolve();
      });
    });
  }

  private async answer(id: number, envelope: unknown, closing: boolean): Promise<void> {
    const result = closing ? failure(CORE_CLOSING) : await this.dispatch(envelope);
    if (this.deps.post({ type: 'invoke.result', id, result })) {
      return;
    }
    this.deps.logger.error('A core reply could not be posted', { id });
    this.deps.post({ type: 'invoke.result', id, result: failure(REPLY_UNDELIVERABLE) });
  }

  private async dispatch(envelope: unknown): Promise<IpcResult<unknown>> {
    const served = await this.served;
    if (served === null) {
      return failure(CORE_NOT_BOOTED);
    }
    try {
      return await served.invokes.dispatch(envelope);
    } catch (error) {
      this.deps.logger.error('A core request failed unexpectedly', { error });
      return failure(toApiError(error));
    }
  }

  private async open(envelope: IpcStreamStartEnvelope): Promise<void> {
    const served = await this.served;
    const { streamId } = envelope;
    const sink = (message: IpcStreamMessage): void => {
      this.deps.post({ type: 'stream.message', message });
    };
    const refusal = this.refusal(served);
    if (served === null || refusal !== null) {
      sink({ streamId, kind: 'error', error: refusal ?? CORE_NOT_BOOTED });
      return;
    }
    try {
      const started = served.streams.start(envelope, sink);
      if (started.ok) {
        return;
      }
      sink({ streamId, kind: 'error', error: started.error });
    } catch (error) {
      this.deps.logger.error('A core stream failed to start', { error });
      sink({ streamId, kind: 'error', error: toApiError(error) });
    }
  }

  private refusal(served: ServedCore | null): ApiErrorBody | null {
    if (served === null) {
      return CORE_NOT_BOOTED;
    }
    return this.stopping ? CORE_CLOSING : null;
  }
}
