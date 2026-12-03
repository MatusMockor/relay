export interface JsonDocument<Value> {
  read(): Promise<Value | null>;
  write(value: Value): Promise<void>;
}
