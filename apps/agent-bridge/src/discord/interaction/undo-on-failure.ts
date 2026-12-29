import type { Undo } from '../selection/message-selection';

export const undoOnFailure = async (delivery: Promise<void>, undo: Undo): Promise<void> => {
  try {
    await delivery;
  } catch (error) {
    undo();
    throw error;
  }
};
