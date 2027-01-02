import { useWork } from '../live/work-store';
import { useOpenedWork } from '../work-context';
import { unsentText } from './unsent-text';

export type UnsentText = (title: string, reason: string) => string;

export const useSaidAbove = (): ((reason: string) => boolean) => {
  const { problem } = useWork(useOpenedWork().work);
  return (reason) => problem?.message === reason;
};

export const useUnsentText = (): UnsentText => {
  const isSaidAbove = useSaidAbove();
  return (title, reason) => (isSaidAbove(reason) ? `${title}.` : unsentText(title, reason));
};
