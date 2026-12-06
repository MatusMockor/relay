import type { Logger } from '@relay/engine';
import type { Timers } from '@relay/local-runtime';
import { channelOfEnvelope, toApiError, uncertainOn } from '@relay/local-runtime/ipc';
import type { ApiErrorBody } from '@relay/shared/api';
import type {
  IpcResult,
  IpcStreamCancelEnvelope,
  IpcStreamMessage,
  IpcStreamStartEnvelope,
} from '@relay/shared/ipc';
import type { FromCore } from '../protocol/from-core';
import {
  MOBILE_RESULT_SCHEMAS,
  type MobileRequest,
  type MobileResult,
} from '../protocol/mobile-request';
import { describeIssues, parseWith } from '../rn/payload-parse';
import { CORE_CLOSING, CORE_NOT_BOOTED, MALFORMED_RESULT, REPLY_UNDELIVERABLE } from './boot-error';
import { InFlightWork } from './in-flight-work';
import type { ServedCore } from './serve-core';

export interface CoreRequestsDeps {
  readonly post: (message: FromCore) => boolean;
  readonly logger: Logger;
  readonly timers: Timers;
  readonly drainTimeoutMs?: number;
}

type Run<Data> = (served: ServedCore) => Promise<IpcResult<Data>>;
type Reply<Data> = (id: number, result: IpcResult<Data>) => FromCore;

const failure = (error: ApiErrorBody): IpcResult<never> => ({ ok: false, error });

const invokeReply: Reply<unknown> = (id, result) => ({ type: 'invoke.result', id, result });
const mobileReply: Reply<MobileResult> = (id, result) => ({ type: 'mobile.result', id, result });

export class CoreRequests {
  readonly booted: Promise<void>;
  private readonly served: Promise<ServedCore | null>;
  private readonly work: InFlightWork;
  private stopping = false;

  constructor(
    served: Promise<ServedCore | null>,
    private readonly deps: CoreRequestsDeps,
  ) {
    this.served = served;
    this.booted = served.then(() => undefined);
    this.work = new InFlightWork(deps);
  }

  invoke(id: number, envelope: unknown): void {
    const run: Run<unknown> = (served) => served.invokes.dispatch(envelope);
    this.work.track(this.answer(id, run, invokeReply, channelOfEnvelope(envelope)));
  }

  request(id: number, request: MobileRequest): void {
    const run: Run<MobileResult> = async (served) =>
      this.checked(request, await served.mobile(request));
    this.work.track(this.answer(id, run, mobileReply, null));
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
    await this.work.drain();
  }

  private async answer<Data>(
    id: number,
    run: Run<Data>,
    reply: Reply<Data>,
    channel: string | null,
  ): Promise<void> {
    const result = this.stopping ? failure(CORE_CLOSING) : await this.dispatch(run, channel);
    if (this.deps.post(reply(id, result))) {
      return;
    }
    this.deps.logger.error('A core reply could not be posted', { id });
    this.deps.post(reply(id, failure(uncertainOn(channel, REPLY_UNDELIVERABLE))));
  }

  private async dispatch<Data>(run: Run<Data>, channel: string | null): Promise<IpcResult<Data>> {
    const served = await this.served;
    if (served === null) {
      return failure(CORE_NOT_BOOTED);
    }
    try {
      return await run(served);
    } catch (error) {
      this.deps.logger.error('A core request failed unexpectedly', { error });
      return failure(uncertainOn(channel, toApiError(error)));
    }
  }

  private checked(
    request: MobileRequest,
    result: IpcResult<MobileResult>,
  ): IpcResult<MobileResult> {
    if (!result.ok) {
      return result;
    }
    const parsing = parseWith(MOBILE_RESULT_SCHEMAS[request.kind])(result.data);
    if (parsing.ok) {
      return { ok: true, data: parsing.value as MobileResult };
    }
    this.deps.logger.warn(describeIssues(request.kind, parsing.issues));
    return failure(MALFORMED_RESULT);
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
