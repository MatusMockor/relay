import { expect } from 'vitest';
import { expectWithinDiscordLimits } from './discord-limits';
import type { RecordedRequest } from './fake-discord';

interface Option {
  label: string;
  value: string;
  description?: string;
  default?: boolean;
}

interface Component {
  type: number;
  content?: string;
  custom_id?: string;
  label?: string;
  url?: string;
  disabled?: boolean;
  options?: Option[];
  components?: Component[];
}

export interface CallbackBody {
  type?: number;
  flags?: number;
  data?: {
    custom_id?: string;
    title?: string;
    flags?: number;
    components?: Component[];
    allowed_mentions?: { parse: string[] };
  };
  components?: Component[];
}

export class ResponseView {
  readonly body: CallbackBody;
  readonly components: Component[];

  constructor(request: RecordedRequest | undefined) {
    expect(request).toBeDefined();
    this.body = request?.body as CallbackBody;
    const top = this.body.data?.components ?? this.body.components ?? [];
    expectWithinDiscordLimits(top);
    this.components = top.flatMap((component) => [component, ...(component.components ?? [])]);
  }

  get text(): string {
    return this.components.flatMap(({ content }) => content ?? []).join('\n');
  }

  options(field: string): Option[] {
    return this.control(field).options ?? [];
  }

  selected(field: string): string | undefined {
    return this.options(field).find((option) => option.default === true)?.label;
  }

  value(field: string, label: string): string {
    const option = this.options(field).find((candidate) => candidate.label === label);
    expect(option, `option ${label} in ${field}`).toBeDefined();
    return option?.value ?? '';
  }

  customId(field: string): string {
    return this.control(field).custom_id ?? '';
  }

  button(label: string): Component {
    const found = this.components.find((component) => component.label === label);
    expect(found, `button ${label}`).toBeDefined();
    return found ?? { type: 0 };
  }

  has(field: string): boolean {
    return this.components.some(({ custom_id: id }) => id?.endsWith(`:${field}`) === true);
  }

  private control(field: string): Component {
    const found = this.components.find(({ custom_id: id }) => id?.endsWith(`:${field}`) === true);
    expect(found, `control ${field}`).toBeDefined();
    return found ?? { type: 0 };
  }
}
