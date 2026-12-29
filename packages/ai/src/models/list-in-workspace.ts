import { type JsonLineSession, withJsonLineSession } from '../process/json-line-session';
import { TempRunWorkspaceFactory } from '../runners/run-workspace';

export interface ListInvocation {
  readonly executable: string;
  readonly args: readonly string[];
  readonly timeoutMs: number;
}

export async function listInWorkspace<T>(
  invocation: ListInvocation,
  talk: (session: JsonLineSession) => Promise<T>,
): Promise<T> {
  const workspace = await new TempRunWorkspaceFactory().create();
  try {
    return await withJsonLineSession({ ...invocation, cwd: workspace.dir }, talk);
  } finally {
    await workspace.dispose();
  }
}
