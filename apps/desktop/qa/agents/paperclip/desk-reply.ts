export interface DeskReply {
  readonly status: number;
  readonly body: unknown;
}

export interface DeskRequest {
  readonly method: string;
  readonly path: string;
  readonly params: URLSearchParams;
  readonly contentType: string;
  readonly raw: string;
}

export interface DeskRoute {
  readonly method: string;
  readonly path: RegExp;
  answer(request: DeskRequest, parts: readonly string[]): DeskReply;
}

export const ok = (body: unknown): DeskReply => ({ status: 200, body });

export const created = (body: unknown): DeskReply => ({ status: 201, body });

export const refused = (status: number, error: string, code?: string): DeskReply => ({
  status,
  body: { error, ...(code === undefined ? {} : { code }) },
});

export const route = (method: string, path: string, answer: DeskRoute['answer']): DeskRoute => ({
  method,
  path: new RegExp(`^/api/${path.replaceAll(':id', '([^/]+)')}$`),
  answer,
});
