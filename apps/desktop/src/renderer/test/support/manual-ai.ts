import type { AiEventListener, MailClient } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import type { AiEvent, AiRunRequest } from '@relay/shared';
import { act } from '@testing-library/react';
import { expect } from 'vitest';

export interface ManualRun {
  readonly request: AiRunRequest;
  readonly listener: AiEventListener;
  stopped: boolean;
}

export const manualAiClient = (runs: ManualRun[]): MailClient => ({
  ...createDemoMailClient({ aiStepMs: 0 }),
  runAi: (request, listener) => {
    const run: ManualRun = { request, listener, stopped: false };
    runs.push(run);
    return () => {
      run.stopped = true;
    };
  },
});

export const emit = (run: ManualRun | undefined, event: AiEvent) => {
  expect(run).toBeDefined();
  act(() => {
    run?.listener(event);
  });
};

export const answerRun = (run: ManualRun | undefined, text: string) => {
  emit(run, { type: 'completed', output: { kind: 'chatAnswer', text, references: [] } });
};

export const failRun = (run: ManualRun | undefined, message: string) => {
  emit(run, { type: 'failed', code: 'process_failed', message });
};

export const chatInputOf = (request: AiRunRequest | undefined) => {
  expect(request?.input.kind).toBe('chatAnswer');
  return request?.input.kind === 'chatAnswer' ? request.input : null;
};
