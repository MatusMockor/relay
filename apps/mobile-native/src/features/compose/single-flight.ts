export const singleFlight = (run: () => Promise<void>): (() => Promise<void>) => {
  let running: Promise<void> | null = null;
  return () => {
    if (running !== null) {
      return running;
    }
    const flight = run().finally(() => {
      running = null;
    });
    running = flight;
    return flight;
  };
};
