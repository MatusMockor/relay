import { useState } from 'react';

export class RegistrationGate {
  private held = false;

  claim(): boolean {
    if (this.held) {
      return false;
    }
    this.held = true;
    return true;
  }

  release(): void {
    this.held = false;
  }
}

export const useRegistrationGate = (shared?: RegistrationGate): RegistrationGate => {
  const [own] = useState(() => new RegistrationGate());
  return shared ?? own;
};
