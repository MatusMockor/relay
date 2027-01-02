const FEW_RUNS = 4;

export const stopLabel = (runs: number): string => {
  if (runs <= 1) {
    return 'Zastaviť';
  }
  return `Zastaviť ${String(runs)} ${runs <= FEW_RUNS ? 'behy' : 'behov'}`;
};
