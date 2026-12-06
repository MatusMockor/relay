const NO_BYTES = Buffer.alloc(0);

export type ChunkKind = 'bytes' | 'nil' | 'omitted';

export interface ChunkAnswer {
  readonly kind: ChunkKind;
  readonly raw: Buffer;
}

export const answerOf = (parts: Map<string, unknown> | undefined, key: string): ChunkAnswer => {
  if (parts?.has(key) !== true) {
    return { kind: 'omitted', raw: NO_BYTES };
  }
  const chunk = parts.get(key);
  if (Buffer.isBuffer(chunk)) {
    return { kind: 'bytes', raw: chunk };
  }
  return { kind: chunk === false ? 'nil' : 'bytes', raw: NO_BYTES };
};

export const explicitlyEmpty = (answer: ChunkAnswer, encodedBytes: number): boolean =>
  answer.kind === 'bytes' || (answer.kind === 'nil' && encodedBytes === 0);
