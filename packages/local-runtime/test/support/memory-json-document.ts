import type { JsonDocument } from '../../src/settings/json-document';

export class MemoryJsonDocument<Value> implements JsonDocument<Value> {
  constructor(private value: Value | null = null) {}

  read(): Promise<Value | null> {
    return Promise.resolve(this.value);
  }

  write(value: Value): Promise<void> {
    this.value = value;
    return Promise.resolve();
  }
}
