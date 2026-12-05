export const oneAtATime = <Input>(
  run: (input: Input) => Promise<void>,
): ((input: Input) => Promise<void>) => {
  let tail: Promise<void> = Promise.resolve();
  return (input) => {
    const next = tail.then(() => run(input));
    tail = next.catch(() => undefined);
    return next;
  };
};
