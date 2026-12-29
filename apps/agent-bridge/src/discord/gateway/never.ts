export const never = <Value>(): Promise<Value> => new Promise(() => undefined);
