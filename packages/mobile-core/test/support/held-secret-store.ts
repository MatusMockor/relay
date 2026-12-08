import { MemorySecretStore } from '@relay/local-runtime/testing';

interface HeldWrite {
  readonly requested: Promise<void>;
  release(): void;
}

export class HeldSecretStore extends MemorySecretStore {
  private gate: { readonly arrive: () => void; readonly open: Promise<void> } | null = null;

  holdNextWrite(): HeldWrite {
    let arrive: () => void = () => undefined;
    let release: () => void = () => undefined;
    const requested = new Promise<void>((resolve) => {
      arrive = resolve;
    });
    const open = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.gate = { arrive, open };
    return { requested, release };
  }

  override async set(key: string, value: string): Promise<void> {
    const gate = this.gate;
    this.gate = null;
    if (gate !== null) {
      gate.arrive();
      await gate.open;
    }
    await super.set(key, value);
  }
}
