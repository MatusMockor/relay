const MISSING_PART = /no such (table|column)/;

const isMissingPart = (error: unknown): boolean => {
  if (!(error instanceof Error)) {
    return false;
  }
  return MISSING_PART.test(error.message) || isMissingPart(error.cause);
};

export const rowsOrNone = <Row>(read: () => Row[]): Row[] => {
  try {
    return read();
  } catch (error) {
    if (isMissingPart(error)) {
      return [];
    }
    throw error;
  }
};
