import { useAppServices } from '../../app/app-services';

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

export const useRegistrationGate = (): RegistrationGate => useAppServices().signIns;
