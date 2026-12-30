import { toApiErrorIssues } from '@relay/shared/api';
import {
  type IpcInvokeChannel,
  ipcInvokeChannels,
  IpcInvokeEnvelopeSchema,
  type IpcInvokeOutput,
  type IpcInvokeParsedInput,
  type IpcResult,
  isIpcInvokeChannel,
} from '@relay/shared/ipc';
import type { z } from 'zod';
import { uncertainOn } from './delivery-uncertain';
import { safeReporter } from './safe-reporter';
import { toApiError } from './to-api-error';

export interface IpcCaller {
  readonly ownerId: string;
}

export const DEFAULT_CALLER: IpcCaller = { ownerId: 'default' };

export type IpcInvokeHandler<C extends IpcInvokeChannel> = (
  input: IpcInvokeParsedInput<C>,
  caller: IpcCaller,
) => Promise<IpcInvokeOutput<C>> | IpcInvokeOutput<C>;

export type IpcInvokeHandlers = { readonly [C in IpcInvokeChannel]?: IpcInvokeHandler<C> };

export type IpcInvokeInputSchemas = {
  readonly [C in IpcInvokeChannel]?: z.ZodType<IpcInvokeParsedInput<C>>;
};

type AnyHandler = (input: unknown, caller: IpcCaller) => unknown;

export type IpcErrorReporter = (channel: string, error: unknown) => void;

const ignoreErrors: IpcErrorReporter = () => undefined;

export class IpcInvokeRouter {
  private readonly reportError: IpcErrorReporter;

  constructor(
    private readonly handlers: IpcInvokeHandlers,
    reportError: IpcErrorReporter = ignoreErrors,
    private readonly inputs: IpcInvokeInputSchemas = {},
  ) {
    this.reportError = safeReporter(reportError);
  }

  async dispatch(
    envelope: unknown,
    caller: IpcCaller = DEFAULT_CALLER,
  ): Promise<IpcResult<unknown>> {
    const parsedEnvelope = IpcInvokeEnvelopeSchema.safeParse(envelope);
    if (!parsedEnvelope.success) {
      return this.fail('validation_failed', 'Malformed IPC request');
    }
    const { channel, input } = parsedEnvelope.data;
    if (!isIpcInvokeChannel(channel)) {
      return this.fail('not_found', `Unknown IPC channel "${channel}"`);
    }
    const handler = this.handlers[channel] as AnyHandler | undefined;
    if (handler === undefined) {
      return this.fail('not_implemented', `IPC channel "${channel}" is not implemented yet`);
    }
    const schema = this.inputs[channel] ?? ipcInvokeChannels[channel].input;
    const parsedInput = schema.safeParse(input);
    if (!parsedInput.success) {
      return {
        ok: false,
        error: {
          code: 'validation_failed',
          message: `Invalid input for "${channel}"`,
          issues: toApiErrorIssues(parsedInput.error),
        },
      };
    }
    return this.run(channel, () => handler(parsedInput.data, caller));
  }

  private async run(channel: IpcInvokeChannel, handle: () => unknown): Promise<IpcResult<unknown>> {
    try {
      const output: unknown = await handle();
      const parsedOutput = ipcInvokeChannels[channel].output.safeParse(output);
      if (!parsedOutput.success) {
        const message = `Handler for "${channel}" returned an invalid result`;
        return { ok: false, error: uncertainOn(channel, { code: 'internal', message }) };
      }
      return { ok: true, data: parsedOutput.data };
    } catch (error) {
      this.reportError(channel, error);
      return { ok: false, error: toApiError(error) };
    }
  }

  private fail(
    code: 'validation_failed' | 'not_found' | 'not_implemented' | 'internal',
    message: string,
  ) {
    return { ok: false, error: { code, message } } as const;
  }
}
