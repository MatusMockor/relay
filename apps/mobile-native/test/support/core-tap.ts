import type { FromCore, ToCore } from '@relay/mobile-core';

type InvokeResult = Extract<FromCore, { type: 'invoke.result' }>;
type RuleKind = 'refuse' | 'hold-request' | 'hold-reply' | 'drop-reply' | 'rewrite-reply';
type InputMatch = (input: unknown) => boolean;
export type ReplyRewrite = (result: InvokeResult['result']) => InvokeResult['result'];

export interface Held {
  readonly reached: Promise<void>;
  readonly release: () => void;
}

interface Gate extends Held {
  readonly opened: Promise<void>;
  readonly reach: () => void;
}

interface Rule {
  readonly channel: string;
  readonly kind: RuleKind;
  readonly matches: InputMatch;
  readonly gate: Gate;
  readonly rewrite: ReplyRewrite;
  remaining: number;
}

const ANY: InputMatch = () => true;

const AS_IS: ReplyRewrite = (result) => result;

const REFUSED: InvokeResult['result'] = {
  ok: false,
  error: { code: 'provider_error', message: 'Server požiadavku odmietol' },
};

const newGate = (): Gate => {
  let reach = (): void => undefined;
  let release = (): void => undefined;
  const reached = new Promise<void>((resolve) => {
    reach = resolve;
  });
  const opened = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { reached, release, opened, reach };
};

export class CoreTap {
  private readonly invoked: { readonly channel: string; readonly input: unknown }[] = [];
  private readonly rules: Rule[] = [];
  private readonly replies = new Map<number, Rule>();

  calls(channel: string): readonly unknown[] {
    return this.invoked.filter((call) => call.channel === channel).map(({ input }) => input);
  }

  refuse(channel: string, times = Number.POSITIVE_INFINITY, matches: InputMatch = ANY): void {
    this.add(channel, 'refuse', matches, times);
  }

  holdRequest(channel: string, matches: InputMatch = ANY, times = 1): Held {
    return this.add(channel, 'hold-request', matches, times);
  }

  holdReply(channel: string, matches: InputMatch = ANY): Held {
    return this.add(channel, 'hold-reply', matches, 1);
  }

  dropReply(channel: string): Promise<void> {
    return this.add(channel, 'drop-reply', ANY, 1).reached;
  }

  rewriteReplies(channel: string, rewrite: ReplyRewrite): void {
    this.add(channel, 'rewrite-reply', ANY, Number.POSITIVE_INFINITY, rewrite);
  }

  clear(): void {
    this.rules.splice(0);
  }

  toCore(message: ToCore, forward: (message: ToCore) => void, answer: (r: FromCore) => void): void {
    if (message.type !== 'invoke') {
      forward(message);
      return;
    }
    const { channel, input } = message.envelope;
    this.invoked.push({ channel, input });
    const rule = this.take(channel, input);
    if (rule?.kind === 'refuse') {
      answer({ type: 'invoke.result', id: message.id, result: REFUSED });
      return;
    }
    if (rule?.kind === 'hold-request') {
      rule.gate.reach();
      void rule.gate.opened.then(() => {
        forward(message);
      });
      return;
    }
    if (rule !== null) {
      this.replies.set(message.id, rule);
    }
    forward(message);
  }

  fromCore(message: FromCore, deliver: (message: FromCore) => void): void {
    const rule = message.type === 'invoke.result' ? this.replies.get(message.id) : undefined;
    if (rule === undefined || message.type !== 'invoke.result') {
      deliver(message);
      return;
    }
    this.replies.delete(message.id);
    rule.gate.reach();
    if (rule.kind === 'drop-reply') {
      return;
    }
    if (rule.kind === 'rewrite-reply') {
      deliver({ ...message, result: rule.rewrite(message.result) });
      return;
    }
    void rule.gate.opened.then(() => {
      deliver(message);
    });
  }

  private add(
    channel: string,
    kind: RuleKind,
    matches: InputMatch,
    times: number,
    rewrite: ReplyRewrite = AS_IS,
  ): Gate {
    const gate = newGate();
    this.rules.push({ channel, kind, matches, gate, rewrite, remaining: times });
    return gate;
  }

  private take(channel: string, input: unknown): Rule | null {
    const rule = this.rules.find(
      (candidate) =>
        candidate.channel === channel && candidate.remaining > 0 && candidate.matches(input),
    );
    if (rule === undefined) {
      return null;
    }
    rule.remaining -= 1;
    return rule;
  }
}
