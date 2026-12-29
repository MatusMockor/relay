export interface ReplyHold {
  readonly reached: Promise<void>;
  release(): void;
}

interface Gate {
  readonly opened: Promise<void>;
  readonly open: () => void;
}

const createGate = (): Gate => {
  let open: () => void = () => undefined;
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { opened, open };
};

export class ReplyHolds {
  private readonly held = new Map<string, { readonly arrival: Gate; readonly exit: Gate }>();

  hold(path: string): ReplyHold {
    const arrival = createGate();
    const exit = createGate();
    this.held.set(path, { arrival, exit });
    return {
      reached: arrival.opened,
      release: () => {
        this.held.delete(path);
        exit.open();
      },
    };
  }

  async pass(path: string): Promise<void> {
    const held = this.held.get(path);
    if (held === undefined) {
      return;
    }
    held.arrival.open();
    await held.exit.opened;
  }
}
