import type { Logger } from '@relay/engine';
import type { LocalCore } from '@relay/local-runtime';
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
import { CORE_CLOSING, CORE_NOT_BOOTED } from './boot-error';

interface ServedCore {
  readonly invokes: IpcInvokeRouter;
  readonly streams: IpcStreamRouter;
}

export interface CoreRequestsDeps {
  readonly post: (message: FromCore) => void;
  readonly logger: Logger;
}

const serve = (core: LocalCore, logger: Logger): ServedCore => ({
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
  private stopping = false;

  constructor(
    core: Promise<LocalCore | null>,
    private readonly deps: CoreRequestsDeps,
  ) {
    this.served = core.then((booted) => (booted === null ? null : serve(booted, deps.logger)));
    this.booted = this.served.then(() => undefined);
  }

  invoke(id: number, envelope: unknown): void {
    void this.answer(id, envelope);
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
  }

  private async answer(id: number, envelope: unknown): Promise<void> {
    const result = await this.dispatch(envelope);
    this.deps.post({ type: 'invoke.result', id, result });
  }

  private async dispatch(envelope: unknown): Promise<IpcResult<unknown>> {
    const served = await this.served;
    const refusal = this.refusal(served);
    if (served === null || refusal !== null) {
      return failure(refusal ?? CORE_NOT_BOOTED);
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
