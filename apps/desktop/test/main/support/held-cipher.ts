import { AesTestCipher } from './aes-test-cipher';

export interface HeldWrite {
  readonly reached: Promise<void>;
  readonly release: () => void;
}

interface Gate {
  readonly opened: Promise<void>;
  readonly open: () => void;
}

const createGate = (): Gate => {
  let open = (): void => undefined;
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { opened, open };
};

export class HeldCipher extends AesTestCipher {
  private next: { readonly arrival: Gate; readonly exit: Gate } | null = null;

  holdNextWrite(): HeldWrite {
    const arrival = createGate();
    const exit = createGate();
    this.next = { arrival, exit };
    return { reached: arrival.opened, release: exit.open };
  }

  override async encrypt(plainText: string): Promise<Uint8Array> {
    const held = this.next;
    this.next = null;
    held?.arrival.open();
    await held?.exit.opened;
    return super.encrypt(plainText);
  }
}
