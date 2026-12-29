export type InTime<Value> = { value: Value } | null;

export const inTime = async <Value>(
  work: Promise<Value>,
  milliseconds: number,
): Promise<InTime<Value>> => {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(resolve, milliseconds, null);
  });
  const answer = work.then((value) => ({ value }));
  answer.catch(() => undefined);
  try {
    return await Promise.race([answer, late]);
  } finally {
    clearTimeout(timer);
  }
};
