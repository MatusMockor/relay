import { useEffect } from 'react';
import { useAppServices } from '../../app/app-services';

export type GateListener = () => void;

export class RegistrationGate {
  private held = false;
  private readonly listeners = new Set<GateListener>();

  claim(): boolean {
    if (this.held) {
      return false;
    }
    this.held = true;
    return true;
  }

  release(): void {
    this.held = false;
    this.listeners.forEach((listener) => {
      listener();
    });
  }

  subscribe(listener: GateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const useRegistrationGate = (): RegistrationGate => useAppServices().signIns;

export const useGateReleased = (listener: GateListener): void => {
  const gate = useRegistrationGate();
  useEffect(() => gate.subscribe(listener), [gate, listener]);
};
