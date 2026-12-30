import type { EventEmitter } from 'node:events';
import { SecretInputCancelledError } from '../read-secret';

export class InterruptedBySignalError extends SecretInputCancelledError {}

const SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const;

const listen = (signals: EventEmitter, onSignal: () => void): (() => void) => {
  for (const signal of SIGNALS) {
    signals.on(signal, onSignal);
  }
  return () => {
    for (const signal of SIGNALS) {
      signals.off(signal, onSignal);
    }
  };
};

export const interruptible = async <T>(
  signals: EventEmitter,
  work: () => Promise<T>,
): Promise<T> => {
  let stopListening = (): void => undefined;
  const interrupted = new Promise<never>((_resolve, reject) => {
    stopListening = listen(signals, () => {
      reject(new InterruptedBySignalError());
    });
  });
  try {
    return await Promise.race([work(), interrupted]);
  } finally {
    stopListening();
  }
};

export const uninterrupted = async <T>(
  signals: EventEmitter,
  work: () => Promise<T>,
): Promise<{ result: T; wasInterrupted: boolean }> => {
  let wasInterrupted = false;
  const stopListening = listen(signals, () => {
    wasInterrupted = true;
  });
  try {
    const result = await work();
    return { result, wasInterrupted };
  } finally {
    stopListening();
  }
};
